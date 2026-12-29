-- Close remaining MVP integrity gaps:
-- 1. The last administrator cannot demote themselves.
-- 2. Imported source_asset_id values must belong to the same owner and case.
-- 3. Failed structured imports can roll back a pending asset through a narrow RPC.
-- 4. Owners may delete only unregistered orphans or their own pending-review objects.

create or replace function public.protect_profile_role_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and (select auth.uid()) is not null
     and coalesce(public.current_profile_role(), '') <> 'admin' then
    raise exception 'Only an administrator can change user access levels';
  end if;

  if old.role = 'admin'
     and new.role is distinct from 'admin' then
    -- Serialize demotions so two concurrent last-admin updates cannot both succeed.
    perform pg_advisory_xact_lock(87231401);
    perform 1
      from public.profiles p
      where p.role = 'admin'
      for update;

    if not exists (
      select 1
      from public.profiles p
      where p.role = 'admin'
        and p.id <> old.id
    ) then
      raise exception 'The last administrator cannot be demoted'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.enforce_imported_source_asset_consistency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset public.clinical_assets%rowtype;
begin
  if new.source_asset_id is null then
    return new;
  end if;

  select * into v_asset
  from public.clinical_assets
  where id = new.source_asset_id;

  if not found then
    raise exception 'Imported source asset was not found' using errcode = '23503';
  end if;
  if v_asset.owner_id is distinct from new.owner_id then
    raise exception 'Imported source asset must belong to the same owner' using errcode = '42501';
  end if;

  if tg_table_name = 'clinical_observations' then
    if v_asset.case_id is distinct from new.case_id then
      raise exception 'Imported clinical rows must use a source asset from the same case' using errcode = '42501';
    end if;
  elsif tg_table_name = 'environmental_measurements' then
    if new.case_id is not null and v_asset.case_id is distinct from new.case_id then
      raise exception 'Imported environmental rows must use a source asset from the same case' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_imported_source_asset_consistency() from public, anon, authenticated;

drop trigger if exists enforce_observation_source_asset_consistency on public.clinical_observations;
create trigger enforce_observation_source_asset_consistency
before insert or update of source_asset_id, owner_id, case_id on public.clinical_observations
for each row execute function public.enforce_imported_source_asset_consistency();

drop trigger if exists enforce_environmental_source_asset_consistency on public.environmental_measurements;
create trigger enforce_environmental_source_asset_consistency
before insert or update of source_asset_id, owner_id, case_id on public.environmental_measurements
for each row execute function public.enforce_imported_source_asset_consistency();

create or replace function public.rollback_failed_clinical_import(p_asset_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_asset public.clinical_assets%rowtype;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_asset
  from public.clinical_assets
  where id = p_asset_id
  for update;

  if not found then
    raise exception 'Clinical asset not found' using errcode = 'P0002';
  end if;
  if v_asset.owner_id is distinct from v_actor then
    raise exception 'Only the asset owner can roll back a failed import' using errcode = '42501';
  end if;
  if v_asset.status <> 'pending_review' then
    raise exception 'Only pending-review assets can be rolled back after a failed import' using errcode = '42501';
  end if;

  delete from public.clinical_observations
  where source_asset_id = p_asset_id
    and owner_id = v_actor;
  delete from public.environmental_measurements
  where source_asset_id = p_asset_id
    and owner_id = v_actor;
  delete from public.clinical_assets
  where id = p_asset_id
    and owner_id = v_actor
    and status = 'pending_review';

  return jsonb_build_object(
    'asset_id', v_asset.id,
    'storage_path', v_asset.storage_path
  );
end;
$$;

revoke all on function public.rollback_failed_clinical_import(uuid) from public, anon;
grant execute on function public.rollback_failed_clinical_import(uuid) to authenticated;

drop policy if exists "case owners can delete unreleased clinical files" on storage.objects;
create policy "case owners can delete unreleased clinical files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'jinox-clinical-assets'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (
    not exists (
      select 1 from public.clinical_assets a
      where a.storage_path = storage.objects.name
    )
    or exists (
      select 1 from public.clinical_assets a
      where a.storage_path = storage.objects.name
        and a.owner_id = (select auth.uid())
        and a.status = 'pending_review'
    )
  )
);
