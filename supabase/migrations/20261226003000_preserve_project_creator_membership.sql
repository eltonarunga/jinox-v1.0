-- Preserve the canonical project creator's owner membership.
-- This is a forward-only safeguard. Review the deployed schema/migration history
-- in a dedicated staging project before applying; do not apply remotely as part
-- of this PR or use this file to bypass the documented migration replay hold.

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

-- Install the protection before checking existing rows. CREATE TRIGGER takes a
-- conflicting table lock, so any membership deletion already in flight completes
-- before installation; the final invariant check then catches it. Deletions that
-- begin after installation are rejected by the trigger.
do $install$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'research_protect_project_owner_membership'
      and tgrelid = 'public.research_project_members'::regclass
      and not tgisinternal
  ) then
    execute $trigger$
      create trigger research_protect_project_owner_membership
      before delete or update of role
      on public.research_project_members
      for each row
      execute function public.research_protect_project_owner_membership()
    $trigger$;
  end if;
end;
$install$;

do $preflight$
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
$preflight$;
