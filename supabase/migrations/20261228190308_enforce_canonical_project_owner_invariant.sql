-- Preserve the canonical project owner and prevent role escalation through
-- membership mutations. Ownership transfer is intentionally not a self-service
-- operation in this MVP; it requires a future audited transfer workflow.

drop policy if exists research_projects_update_manager on public.research_projects;

create or replace function public.enforce_canonical_project_owner_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_owner_id uuid; v_new_owner_id uuid;
begin
  if tg_op = 'INSERT' then
    select p.owner_id into v_owner_id from public.research_projects p where p.id = new.project_id;
    if not found then raise exception 'Project not found' using errcode = '23503'; end if;
    if new.user_id = v_owner_id and new.role <> 'owner' then
      raise exception 'Canonical project owner must retain the owner role' using errcode = '42501';
    end if;
    if new.role = 'owner' and new.user_id <> v_owner_id then
      raise exception 'Only the canonical project owner may hold the owner role' using errcode = '42501';
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    select p.owner_id into v_owner_id from public.research_projects p where p.id = old.project_id;
    if found and old.user_id = v_owner_id and old.role = 'owner'
       and (new.project_id is distinct from old.project_id
            or new.user_id is distinct from old.user_id
            or new.role <> 'owner') then
      raise exception 'Canonical project owner membership cannot be moved or demoted' using errcode = '42501';
    end if;
    select p.owner_id into v_new_owner_id from public.research_projects p where p.id = new.project_id;
    if found and new.user_id = v_new_owner_id and new.role <> 'owner' then
      raise exception 'Canonical project owner must retain the owner role' using errcode = '42501';
    end if;
    if found and new.role = 'owner' and new.user_id <> v_new_owner_id then
      raise exception 'Only the canonical project owner may hold the owner role' using errcode = '42501';
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    select p.owner_id into v_owner_id from public.research_projects p where p.id = old.project_id;
    if found and old.user_id = v_owner_id and old.role = 'owner' then
      raise exception 'Canonical project owner membership cannot be removed' using errcode = '42501';
    end if;
    return old;
  end if;
  return null;
end;
$$;
revoke all on function public.enforce_canonical_project_owner_membership() from public, anon, authenticated;
drop trigger if exists enforce_canonical_project_owner_membership on public.research_project_members;
create trigger enforce_canonical_project_owner_membership
before insert or update or delete on public.research_project_members
for each row execute function public.enforce_canonical_project_owner_membership();

create or replace function public.prevent_project_owner_transfer()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Project ownership transfer requires an audited transfer workflow' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_project_owner_transfer() from public, anon, authenticated;
drop trigger if exists prevent_project_owner_transfer on public.research_projects;
create trigger prevent_project_owner_transfer
before update of owner_id on public.research_projects
for each row execute function public.prevent_project_owner_transfer();
