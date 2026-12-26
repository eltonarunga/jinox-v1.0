-- Preserve the canonical project creator's owner membership.
-- This is a forward-only safeguard. Review the deployed schema/migration history
-- in a dedicated staging project before applying; do not apply remotely as part
-- of this PR or use this file to bypass the documented migration replay hold.

-- Serialize membership mutations across the preflight and trigger installation.
-- Supabase applies each migration transactionally, so this lock remains held until
-- the migration commits and the protecting trigger is active.
lock table public.research_project_members in share row exclusive mode;

do $
begin
  if exists (
    select 1
    from public.research_projects p
    left join public.research_project_members m
      on m.project_id = p.id
     and m.user_id = p.owner_id
     and m.role = 'owner'
    where m.project_id is null
  ) then
    raise exception
      'Project owner membership invariant is not satisfied; reconcile existing projects before applying this migration.';
  end if;
end;
$$;

create or replace function public.research_protect_project_owner_membership()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project_owner_id uuid;
begin
  select p.owner_id
    into v_project_owner_id
  from public.research_projects p
  where p.id = old.project_id;

  -- Permit normal project deletion cascades after the parent row is gone.
  if not found then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if old.user_id = v_project_owner_id and old.role = 'owner' then
    if tg_op = 'DELETE' then
      raise exception
        'The project creator must retain owner membership. Use an approved ownership-transfer workflow before removing this account.'
        using errcode = '23514';
    end if;

    if new.role is distinct from 'owner' then
      raise exception
        'The project creator must retain owner membership. Use an approved ownership-transfer workflow before changing this role.'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.research_protect_project_owner_membership()
  from public, anon, authenticated, service_role;

drop trigger if exists research_protect_project_owner_membership
  on public.research_project_members;

create trigger research_protect_project_owner_membership
before delete or update of role
on public.research_project_members
for each row
execute function public.research_protect_project_owner_membership();
