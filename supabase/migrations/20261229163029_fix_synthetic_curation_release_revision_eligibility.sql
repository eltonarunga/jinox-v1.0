-- Preserve the synthetic-data workflow while enforcing current-assignee
-- and latest-revision eligibility at curation and release boundaries.
-- Lock order is dataset -> dataset_item, shared with release creation and
-- annotation workflow writes.

create or replace function public.curate_dataset_item(
  p_dataset_item_id uuid,
  p_decision text,
  p_rationale text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_item public.dataset_items%rowtype;
  v_dataset public.research_datasets%rowtype;
  v_dataset_id uuid;
  v_asset public.clinical_assets%rowtype;
  v_case public.clinical_cases%rowtype;
  v_event public.dataset_item_curation_events%rowtype;
  v_rationale text := btrim(coalesce(p_rationale, ''));
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('include', 'exclude', 'remediation_required') then
    raise exception 'Unsupported curation decision' using errcode = '22023';
  end if;
  if char_length(v_rationale) > 5000
     or (p_decision <> 'include' and char_length(v_rationale) < 3) then
    raise exception 'A concise rationale is required for exclusion or remediation' using errcode = '22023';
  end if;

  select i.dataset_id into v_dataset_id
  from public.dataset_items i
  where i.id = p_dataset_item_id;
  if not found then
    raise exception 'Dataset item not found' using errcode = 'P0002';
  end if;

  select d.* into v_dataset
  from public.research_datasets d
  where d.id = v_dataset_id
  for update;
  if not found then
    raise exception 'Dataset not found' using errcode = 'P0002';
  end if;

  select i.* into v_item
  from public.dataset_items i
  where i.id = p_dataset_item_id
  for update;
  if not found or v_item.dataset_id is distinct from v_dataset.id then
    raise exception 'Dataset item changed during curation; retry' using errcode = '40001';
  end if;

  if not (
    public.research_can_manage_project(v_dataset.project_id)
    or public.research_current_user_has_project_role(v_dataset.project_id, array['reviewer']::text[])
  ) then
    raise exception 'Reviewer or project manager access required' using errcode = '42501';
  end if;

  if p_decision = 'include' then
    if v_dataset.consent_basis = 'pending_review'
       or v_dataset.status in ('restricted', 'archived')
       or (v_dataset.consent_basis = 'public_licensed' and nullif(btrim(v_dataset.license), '') is null) then
      raise exception 'Dataset rights and status must be resolved before inclusion' using errcode = '22023';
    end if;
    if v_item.status <> 'accepted' then
      raise exception 'Only independently accepted annotation items can be included' using errcode = '22023';
    end if;

    -- Select the latest revision first, regardless of status. A newer draft
    -- must invalidate an older submitted/accepted revision.
    if v_item.assigned_to is null or not exists (
      select 1
      from (
        select a.id, a.status
        from public.dataset_annotations a
        where a.dataset_item_id = v_item.id
          and a.annotator_id = v_item.assigned_to
        order by a.revision desc, a.created_at desc, a.id desc
        limit 1
      ) current_annotation
      join lateral (
        select r.decision
        from public.annotation_reviews r
        where r.annotation_id = current_annotation.id
        order by r.created_at desc, r.id desc
        limit 1
      ) latest_review on latest_review.decision = 'accepted'
      where current_annotation.status = 'submitted'
    ) then
      raise exception 'An independently accepted current annotation revision from the current assigned researcher is required'
        using errcode = '22023';
    end if;

    if v_item.source_kind = 'synthetic_structured' then
      if v_dataset.source_type <> 'synthetic'
         or v_dataset.consent_basis <> 'synthetic_data'
         or v_item.structured_payload is null then
        raise exception 'Only validated synthetic records can use the metadata-only release path' using errcode = '22023';
      end if;
    else
      select * into v_asset
      from public.clinical_assets
      where id = v_item.clinical_asset_id;
      if not found or v_asset.status <> 'approved' or v_asset.checksum_sha256 is null then
        raise exception 'The source asset must be approved and have a recorded SHA-256 checksum' using errcode = '22023';
      end if;

      select * into v_case
      from public.clinical_cases
      where id = v_asset.case_id;
      if not found or v_case.status <> 'open'
         or v_case.consent_status not in ('obtained', 'ethics_waiver') then
        raise exception 'The source case must have current consent or a documented ethics waiver' using errcode = '22023';
      end if;
    end if;
  end if;

  insert into public.dataset_item_curation_events (
    dataset_item_id, curator_id, decision, rationale
  ) values (
    p_dataset_item_id, v_actor, p_decision, v_rationale
  )
  returning * into v_event;

  insert into public.research_audit_logs (
    project_id, actor_id, action, resource_type, resource_id, details
  ) values (
    v_dataset.project_id, v_actor, 'dataset_item.curated', 'dataset_item', v_item.id,
    jsonb_build_object('decision', p_decision, 'curation_event_id', v_event.id)
  );

  return jsonb_build_object(
    'id', v_event.id,
    'dataset_item_id', v_event.dataset_item_id,
    'decision', v_event.decision,
    'rationale', v_event.rationale,
    'created_at', v_event.created_at
  );
end;
$$;

revoke all on function public.curate_dataset_item(uuid, text, text) from public, anon;
grant execute on function public.curate_dataset_item(uuid, text, text) to authenticated;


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

  -- Serialize release creation against item-level annotation and curation
  -- writes. Use stable ordering to reduce deadlock risk.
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
      -- Choose the latest revision for the current assignee before testing
      -- whether it is submitted. Do not let an older accepted revision pass
      -- when the latest revision is a draft.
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

  v_checksum := encode(public.digest(convert_to(v_manifest::text, 'UTF8'), 'sha256'), 'hex');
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
