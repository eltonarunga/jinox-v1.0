-- Reconcile any missing/mislabelled canonical owner rows before enforcing the invariant.
insert into public.research_project_members (project_id, user_id, role)
select p.id, p.owner_id, 'owner'
from public.research_projects p
on conflict (project_id, user_id)
do update set role = 'owner'
where public.research_project_members.role is distinct from 'owner';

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
    if found and old.user_id = v_owner_id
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
    if found and old.user_id = v_owner_id then
      raise exception 'Canonical project owner membership cannot be removed' using errcode = '42501';
    end if;
    return old;
  end if;
  return null;
end;
$$;
