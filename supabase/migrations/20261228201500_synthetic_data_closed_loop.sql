-- Synthetic structured records provide a safe, usable closed-loop MVP while
-- uninspected clinical file intake remains disabled. No patient or source-file
-- content is accepted by this pathway.
alter table public.dataset_items
  alter column clinical_asset_id drop not null;

alter table public.dataset_items
  add column if not exists source_kind text not null default 'clinical_asset',
  add column if not exists structured_payload jsonb;

alter table public.dataset_items
  drop constraint if exists dataset_items_source_payload_check;

alter table public.dataset_items
  add constraint dataset_items_source_payload_check check (
    (
      source_kind = 'clinical_asset'
      and clinical_asset_id is not null
      and structured_payload is null
    )
    or
    (
      source_kind = 'synthetic_structured'
      and clinical_asset_id is null
      and structured_payload is not null
      and jsonb_typeof(structured_payload) = 'object'
      and structured_payload ?& array['record_code','category','scenario_code']
      and structured_payload - array['record_code','category','scenario_code'] = '{}'::jsonb
      and (structured_payload ->> 'record_code') ~ '^SYN-[A-Z0-9]{4,16}$'
      and (structured_payload ->> 'category') = any(array[
        'caries','periodontal','fluorosis','oral_mucosa','occlusion','other'
      ])
      and (structured_payload ->> 'scenario_code') ~ '^SYN-[A-Z0-9-]{3,40}$'
    )
  );

create unique index if not exists dataset_items_synthetic_record_code_uidx
  on public.dataset_items(dataset_id, (structured_payload ->> 'record_code'))
  where source_kind = 'synthetic_structured';

-- Synthetic item creation is a manager-only RPC. The dataset itself must be
-- explicitly classified as synthetic with a synthetic-data rights basis.
create or replace function public.create_synthetic_dataset_item(
  p_dataset_id uuid,
  p_record_code text,
  p_category text,
  p_scenario_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_dataset public.research_datasets%rowtype;
  v_item public.dataset_items%rowtype;
  v_payload jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_record_code is null or p_record_code !~ '^SYN-[A-Z0-9]{4,16}$'
     or p_scenario_code is null or p_scenario_code !~ '^SYN-[A-Z0-9-]{3,40}$'
     or p_category is null or p_category not in (
       'caries','periodontal','fluorosis','oral_mucosa','occlusion','other'
     ) then
    raise exception 'Use a valid synthetic record code, scenario code and category' using errcode = '22023';
  end if;

  select * into v_dataset
  from public.research_datasets
  where id = p_dataset_id
  for update;

  if not found then
    raise exception 'Dataset not found' using errcode = 'P0002';
  end if;
  if not public.research_can_manage_project(v_dataset.project_id) then
    raise exception 'Project manager access required' using errcode = '42501';
  end if;
  if v_dataset.source_type <> 'synthetic'
     or v_dataset.consent_basis <> 'synthetic_data'
     or v_dataset.status in ('restricted','archived') then
    raise exception 'Structured records are available only in active synthetic datasets with a synthetic-data rights basis' using errcode = '22023';
  end if;

  v_payload := jsonb_build_object(
    'record_code', p_record_code,
    'category', p_category,
    'scenario_code', p_scenario_code
  );

  insert into public.dataset_items (
    dataset_id, clinical_asset_id, added_by, status, source_kind, structured_payload
  ) values (
    p_dataset_id, null, v_actor, 'queued', 'synthetic_structured', v_payload
  )
  returning * into v_item;

  insert into public.research_audit_logs (
    project_id, actor_id, action, resource_type, resource_id, details
  ) values (
    v_dataset.project_id, v_actor, 'dataset.synthetic_item_created',
    'dataset_item', v_item.id,
    jsonb_build_object('record_code', p_record_code, 'category', p_category)
  );

  return jsonb_build_object(
    'id', v_item.id,
    'dataset_id', v_item.dataset_id,
    'status', v_item.status,
    'source_kind', v_item.source_kind,
    'structured_payload', v_item.structured_payload,
    'created_at', v_item.created_at
  );
end;
$$;

revoke all on function public.create_synthetic_dataset_item(uuid, text, text, text) from public, anon;
grant execute on function public.create_synthetic_dataset_item(uuid, text, text, text) to authenticated;

-- Curation accepts either a verified clinical asset (existing guarded path) or
-- a constrained synthetic record. Both require an accepted independent review.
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

  select d.* into v_dataset
  from public.research_datasets d
  join public.dataset_items i on i.dataset_id = d.id
  where i.id = p_dataset_item_id
  for update of d, i;

  if not found then
    raise exception 'Dataset item not found' using errcode = 'P0002';
  end if;
  if not (
    public.research_can_manage_project(v_dataset.project_id)
    or public.research_current_user_has_project_role(v_dataset.project_id, array['reviewer']::text[])
  ) then
    raise exception 'Reviewer or project manager access required' using errcode = '42501';
  end if;

  select * into v_item from public.dataset_items where id = p_dataset_item_id;

  if p_decision = 'include' then
    if v_dataset.consent_basis = 'pending_review'
       or v_dataset.status in ('restricted', 'archived')
       or (v_dataset.consent_basis = 'public_licensed' and nullif(btrim(v_dataset.license), '') is null) then
      raise exception 'Dataset rights and status must be resolved before inclusion' using errcode = '22023';
    end if;
    if v_item.status <> 'accepted' then
      raise exception 'Only independently accepted annotation items can be included' using errcode = '22023';
    end if;
    if not exists (
      select 1
      from public.dataset_annotations a
      join lateral (
        select r.decision
        from public.annotation_reviews r
        where r.annotation_id = a.id
        order by r.created_at desc, r.id desc
        limit 1
      ) latest_review on latest_review.decision = 'accepted'
      where a.dataset_item_id = v_item.id
        and a.status = 'submitted'
    ) then
      raise exception 'An independently accepted annotation is required' using errcode = '22023';
    end if;

    if v_item.source_kind = 'synthetic_structured' then
      if v_dataset.source_type <> 'synthetic'
         or v_dataset.consent_basis <> 'synthetic_data'
         or v_item.structured_payload is null then
        raise exception 'Only validated synthetic records can use the metadata-only release path' using errcode = '22023';
      end if;
    else
      select * into v_asset from public.clinical_assets where id = v_item.clinical_asset_id;
      if not found or v_asset.status <> 'approved' or v_asset.checksum_sha256 is null then
        raise exception 'The source asset must be approved and have a recorded SHA-256 checksum' using errcode = '22023';
      end if;
      select * into v_case from public.clinical_cases where id = v_asset.case_id;
      if not found or v_case.status <> 'open'
         or v_case.consent_status not in ('obtained', 'ethics_waiver') then
        raise exception 'The source case must have current consent or a documented ethics waiver' using errcode = '22023';
      end if;
    end if;
  end if;

  insert into public.dataset_item_curation_events (
    dataset_item_id, curator_id, decision, rationale
  ) values (p_dataset_item_id, v_actor, p_decision, v_rationale)
  returning * into v_event;

  insert into public.research_audit_logs (
    project_id, actor_id, action, resource_type, resource_id, details
  ) values (
    v_dataset.project_id, v_actor, 'dataset_item.curated', 'dataset_item', v_item.id,
    jsonb_build_object('decision', p_decision, 'curation_event_id', v_event.id)
  );

  return jsonb_build_object(
    'id', v_event.id, 'dataset_item_id', v_event.dataset_item_id,
    'decision', v_event.decision, 'rationale', v_event.rationale,
    'created_at', v_event.created_at
  );
end;
$$;

revoke all on function public.curate_dataset_item(uuid, text, text) from public, anon;
grant execute on function public.curate_dataset_item(uuid, text, text) to authenticated;

-- Immutable release manifest supports safe synthetic metadata export without
-- exposing filenames, storage paths, case codes, free-text findings or notes.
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

  select * into v_dataset from public.research_datasets
  where id = p_dataset_id for update;
  if not found then raise exception 'Dataset not found' using errcode = 'P0002'; end if;
  if not public.research_can_manage_project(v_dataset.project_id) then
    raise exception 'Project manager access required to create a dataset release' using errcode = '42501';
  end if;
  if v_dataset.consent_basis = 'pending_review'
     or v_dataset.status in ('restricted','archived')
     or (v_dataset.consent_basis = 'public_licensed' and nullif(btrim(v_dataset.license), '') is null) then
    raise exception 'Dataset rights and status must be resolved before release' using errcode = '22023';
  end if;

  select coalesce(max(release_number), 0) + 1 into v_release_number
  from public.dataset_releases where dataset_id = p_dataset_id;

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
      select an.id, an.schema_version, an.labels
      from public.dataset_annotations an
      join lateral (
        select r.decision, r.created_at
        from public.annotation_reviews r
        where r.annotation_id = an.id
        order by r.created_at desc, r.id desc
        limit 1
      ) latest_review on latest_review.decision = 'accepted'
      where an.dataset_item_id = i.id and an.status = 'submitted'
      order by an.revision desc, latest_review.created_at desc
      limit 1
    ) annotation on true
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
          and c.consent_status in ('obtained','ethics_waiver')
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
      'dataset_id', p_dataset_id, 'release_number', v_release_number,
      'record_count', v_record_count, 'manifest_sha256', v_checksum
    )
  );

  return jsonb_build_object(
    'id', v_release.id, 'dataset_id', v_release.dataset_id,
    'release_number', v_release.release_number, 'record_count', v_release.record_count,
    'manifest_sha256', v_release.manifest_sha256, 'created_at', v_release.created_at
  );
end;
$$;

revoke all on function public.create_dataset_release(uuid) from public, anon;
grant execute on function public.create_dataset_release(uuid) to authenticated;
