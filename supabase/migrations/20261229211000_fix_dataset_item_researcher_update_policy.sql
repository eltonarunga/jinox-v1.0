-- The dataset item UPDATE policy used an unqualified status check inside a
-- research_datasets subquery. PostgreSQL bound that name to research_datasets.status
-- (metadata_only and similar), so assigned researchers could not move items through
-- queued/in_progress/submitted. Qualify the item status and restore column-level
-- updates so clients cannot rewrite source identity after insert.

drop policy if exists "managers assign items and researchers update own status" on public.dataset_items;
create policy "managers assign items and researchers update own status"
on public.dataset_items for update to authenticated
using (
  exists (
    select 1 from public.research_datasets d
    where d.id = dataset_items.dataset_id
      and (
        public.research_can_manage_project(d.project_id)
        or (
          dataset_items.assigned_to = (select auth.uid())
          and public.research_current_user_has_project_role(d.project_id, array['researcher']::text[])
        )
      )
  )
)
with check (
  exists (
    select 1 from public.research_datasets d
    where d.id = dataset_items.dataset_id
      and (
        public.research_can_manage_project(d.project_id)
        or (
          dataset_items.assigned_to = (select auth.uid())
          and public.research_current_user_has_project_role(d.project_id, array['researcher']::text[])
          and dataset_items.status in ('queued','in_progress','submitted')
        )
      )
  )
  and (
    assigned_to is null
    or exists (
      select 1 from public.research_datasets d
      join public.research_project_members m on m.project_id = d.project_id
      where d.id = dataset_items.dataset_id
        and m.user_id = dataset_items.assigned_to
        and m.role = 'researcher'
    )
  )
);

revoke update on public.dataset_items from authenticated;
grant update (assigned_to, status) on public.dataset_items to authenticated;

-- TRUNCATE bypasses row-level security. Clients must not hold it on application tables.
revoke truncate on all tables in schema public from public, anon, authenticated;

-- pgcrypto lives in the extensions schema on Supabase. The release RPC pins
-- search_path to empty, so public.digest does not resolve.
create or replace function public.create_dataset_release(p_dataset_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_dataset public.research_datasets%rowtype;
  v_release_number integer;
  v_manifest jsonb;
  v_record_count integer;
  v_checksum text;
  v_release public.dataset_releases%rowtype;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_dataset
  from public.research_datasets
  where id = p_dataset_id
  for update;
  if not found then
    raise exception 'Dataset not found' using errcode = 'P0002';
  end if;
  if not public.research_can_manage_project(v_dataset.project_id) then
    raise exception 'Project manager access required to create a dataset release' using errcode = '42501';
  end if;
  if v_dataset.consent_basis = 'pending_review'
     or v_dataset.status in ('restricted', 'archived')
     or (v_dataset.consent_basis = 'public_licensed' and nullif(btrim(v_dataset.license), '') is null) then
    raise exception 'Dataset rights and status must be resolved before release' using errcode = '22023';
  end if;

  perform 1
  from public.dataset_items i
  where i.dataset_id = p_dataset_id
  order by i.id
  for update;

  select coalesce(max(release_number), 0) + 1 into v_release_number
  from public.dataset_releases
  where dataset_id = p_dataset_id;

  select jsonb_build_object(
    'manifest_version', 'jinox-dataset-manifest-v2',
    'dataset_id', p_dataset_id,
    'dataset_name', v_dataset.name,
    'modality', v_dataset.modality,
    'release_number', v_release_number,
    'generated_at', now(),
    'records', coalesce(jsonb_agg(
      case
        when eligible.source_kind = 'synthetic_structured' then
          jsonb_build_object(
            'dataset_item_id', eligible.dataset_item_id,
            'source_kind', eligible.source_kind,
            'record', eligible.structured_payload,
            'annotation_id', eligible.annotation_id,
            'annotation_schema_version', eligible.annotation_schema_version,
            'label', eligible.annotation_label
          )
        else
          jsonb_build_object(
            'dataset_item_id', eligible.dataset_item_id,
            'source_kind', eligible.source_kind,
            'asset_id', eligible.asset_id,
            'modality', eligible.asset_modality,
            'recorded_checksum_sha256', eligible.recorded_checksum_sha256,
            'annotation_id', eligible.annotation_id,
            'annotation_schema_version', eligible.annotation_schema_version,
            'label', eligible.annotation_label
          )
      end order by eligible.dataset_item_id
    ), '[]'::jsonb)
  ) into v_manifest
  from (
    select
      i.id as dataset_item_id,
      i.source_kind,
      i.structured_payload,
      a.id as asset_id,
      a.modality as asset_modality,
      a.checksum_sha256 as recorded_checksum_sha256,
      annotation.id as annotation_id,
      annotation.schema_version as annotation_schema_version,
      annotation.labels ->> 'label' as annotation_label
    from public.dataset_items i
    left join public.clinical_assets a on a.id = i.clinical_asset_id
    left join public.clinical_cases c on c.id = a.case_id
    join lateral (
      select e.decision
      from public.dataset_item_curation_events e
      where e.dataset_item_id = i.id
      order by e.created_at desc, e.id desc
      limit 1
    ) latest_curation on latest_curation.decision = 'include'
    join lateral (
      select an.id, an.schema_version, an.labels, an.status
      from public.dataset_annotations an
      where an.dataset_item_id = i.id
        and i.assigned_to is not null
        and an.annotator_id = i.assigned_to
      order by an.revision desc, an.created_at desc, an.id desc
      limit 1
    ) annotation on annotation.status = 'submitted'
    join lateral (
      select r.decision
      from public.annotation_reviews r
      where r.annotation_id = annotation.id
      order by r.created_at desc, r.id desc
      limit 1
    ) latest_review on latest_review.decision = 'accepted'
    where i.dataset_id = p_dataset_id
      and i.status = 'accepted'
      and (
        (
          i.source_kind = 'synthetic_structured'
          and v_dataset.source_type = 'synthetic'
          and v_dataset.consent_basis = 'synthetic_data'
          and i.structured_payload is not null
        )
        or
        (
          i.source_kind = 'clinical_asset'
          and a.status = 'approved'
          and a.checksum_sha256 is not null
          and c.status = 'open'
          and c.consent_status in ('obtained', 'ethics_waiver')
        )
      )
  ) eligible;

  v_record_count := jsonb_array_length(v_manifest -> 'records');
  if v_record_count = 0 then
    raise exception 'No eligible included records are available for release' using errcode = '22023';
  end if;

  v_checksum := encode(extensions.digest(convert_to(v_manifest::text, 'UTF8'), 'sha256'), 'hex');
  insert into public.dataset_releases (
    dataset_id, release_number, record_count, manifest, manifest_sha256, created_by
  ) values (
    p_dataset_id, v_release_number, v_record_count, v_manifest, v_checksum, v_actor
  ) returning * into v_release;

  insert into public.research_audit_logs (
    project_id, actor_id, action, resource_type, resource_id, details
  ) values (
    v_dataset.project_id, v_actor, 'dataset.release_created', 'dataset_release', v_release.id,
    jsonb_build_object(
      'dataset_id', p_dataset_id,
      'release_number', v_release_number,
      'record_count', v_record_count,
      'manifest_sha256', v_checksum
    )
  );

  return jsonb_build_object(
    'id', v_release.id,
    'dataset_id', v_release.dataset_id,
    'release_number', v_release.release_number,
    'record_count', v_release.record_count,
    'manifest_sha256', v_release.manifest_sha256,
    'created_at', v_release.created_at
  );
end;
$$;

revoke all on function public.create_dataset_release(uuid) from public, anon;
grant execute on function public.create_dataset_release(uuid) to authenticated;
