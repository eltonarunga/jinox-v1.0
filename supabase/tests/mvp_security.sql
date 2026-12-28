begin;

select plan(13);

select ok(
  (select count(*) = 22 and count(*) filter (where relrowsecurity) = 22
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'),
  'all 22 public application tables have RLS enabled'
);

select ok(
  not has_table_privilege('anon', 'public.research_projects', 'SELECT'),
  'anonymous users cannot read research projects'
);

select ok(
  has_table_privilege('authenticated', 'public.research_projects', 'SELECT')
  and has_table_privilege('authenticated', 'public.research_projects', 'INSERT')
  and has_table_privilege('authenticated', 'public.research_projects', 'UPDATE'),
  'authenticated project operations have the required table privileges'
);

select ok(
  not has_table_privilege('authenticated', 'public.research_audit_logs', 'INSERT'),
  'authenticated users cannot directly insert audit rows'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'research_audit_logs' and cmd = 'INSERT'
  ),
  'research audit log has no direct client INSERT policy'
);

select ok(
  has_function_privilege(
    'authenticated',
    'public.create_research_project_with_audit(text,text,text)',
    'EXECUTE'
  ) and not has_function_privilege(
    'anon',
    'public.create_research_project_with_audit(text,text,text)',
    'EXECUTE'
  ),
  'atomic project creation RPC is authenticated-only'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'research_projects'
      and policyname = 'research_projects_update_manager'
  ),
  'broad manager project-update policy is removed'
);

select ok(
  exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'research_project_members'
      and t.tgname = 'enforce_canonical_project_owner_membership'
      and not t.tgisinternal
  ),
  'canonical project owner membership trigger exists'
);

select ok(
  exists (
    select 1 from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'research_projects'
      and t.tgname = 'prevent_project_owner_transfer'
      and not t.tgisinternal
  ),
  'project ownership transfer guard exists'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'case owners can upload private clinical files'
  ),
  'uninspected client uploads to the final clinical bucket are disabled'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname in (
        'case owners can update private clinical files',
        'case owners can delete private clinical files'
      )
  ),
  'clients cannot mutate registered clinical Storage objects'
);

select ok(
  has_table_privilege('authenticated', 'public.dataset_items', 'UPDATE')
  and has_table_privilege('authenticated', 'public.dataset_annotations', 'UPDATE'),
  'annotation assignment and draft update table privileges are present'
);

select ok(
  not has_table_privilege('anon', 'public.clinical_cases', 'SELECT')
  and not has_table_privilege('anon', 'public.dataset_items', 'SELECT'),
  'anonymous users cannot read clinical cases or dataset work items'
);

select * from finish();

rollback;
