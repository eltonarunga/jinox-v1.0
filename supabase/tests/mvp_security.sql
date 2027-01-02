begin;

select plan(38);

select ok(
  (select count(*) = 22
   from (values
     ('annotation_reviews'), ('clinical_assessments'), ('clinical_asset_reviews'),
     ('clinical_assets'), ('clinical_cases'), ('clinical_observations'), ('counties'),
     ('dataset_annotations'), ('dataset_item_curation_events'), ('dataset_items'),
     ('dataset_releases'), ('dataset_snapshots'), ('environmental_measurements'),
     ('genetic_risk_studies'), ('model_versions'), ('profiles'), ('research_audit_logs'),
     ('research_consents'), ('research_datasets'), ('research_experiments'),
     ('research_project_members'), ('research_projects')
   ) expected(table_name)
   join pg_class c on c.relname = expected.table_name
   join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
   where c.relkind = 'r' and c.relrowsecurity),
  'all 22 public application tables exist and have RLS enabled'
);

select ok(
  not has_table_privilege('anon', 'public.research_projects', 'SELECT'),
  'anonymous users cannot read research projects'
);

select ok(
  has_table_privilege('authenticated', 'public.research_projects', 'SELECT')
  and has_table_privilege('authenticated', 'public.research_projects', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.research_projects', 'INSERT'),
  'authenticated project reads and updates are granted while audited inserts stay RPC-only'
);

select ok(
  not has_table_privilege('authenticated', 'public.research_audit_logs', 'INSERT'),
  'authenticated users cannot directly insert audit rows'
);

select ok(
  not has_table_privilege('authenticated', 'public.research_projects', 'INSERT')
  and not has_table_privilege('authenticated', 'public.research_datasets', 'INSERT')
  and not has_table_privilege('authenticated', 'public.research_experiments', 'INSERT')
  and not has_table_privilege('authenticated', 'public.research_consents', 'INSERT'),
  'audited research records can only be created through atomic RPCs'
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
    select 1
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and has_function_privilege('anon', p.oid, 'EXECUTE')
      and not exists (
        select 1 from pg_depend d
        join pg_extension e on e.oid = d.refobjid
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
  ),
  'no application SECURITY DEFINER function is executable by anonymous users'
);

select ok(
  not exists (
    select 1
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (
        select 1 from unnest(coalesce(p.proconfig, array[]::text[])) cfg
        where cfg like 'search_path=%'
      )
  ),
  'all public SECURITY DEFINER functions pin their search_path'
);

select ok(
  not exists (
    select 1
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and pg_get_function_result(p.oid) <> 'trigger'
      and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and not exists (
        select 1 from pg_depend d
        join pg_extension e on e.oid = d.refobjid
        where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
      )
  ),
  'authenticated users retain execute on application SECURITY DEFINER RPCs and RLS helpers'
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
  has_column_privilege('authenticated', 'public.dataset_items', 'assigned_to', 'UPDATE')
  and has_column_privilege('authenticated', 'public.dataset_items', 'status', 'UPDATE')
  and has_table_privilege('authenticated', 'public.dataset_annotations', 'UPDATE'),
  'annotation assignment and draft update table privileges are present'
);

select ok(
  not has_table_privilege('anon', 'public.clinical_cases', 'SELECT')
  and not has_table_privilege('anon', 'public.dataset_items', 'SELECT'),
  'anonymous users cannot read clinical cases or dataset work items'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select is(
  (select count(*) from public.research_projects),
  0::bigint,
  'an unrelated authenticated identity sees no research projects'
);
select throws_ok(
  'select public.register_research_dataset_with_audit(''22222222-2222-4222-8222-222222222222'', ''Synthetic unauthorized probe'', '''', ''clinical_text'', ''synthetic'', ''synthetic_data'', null, 0)',
  '42501',
  'Project manager access required',
  'a non-member cannot register a research dataset'
);
reset role;


select ok(
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'dataset_items'
      and column_name = 'clinical_asset_id' and is_nullable = 'YES'
  ) and exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'dataset_items'
      and column_name = 'source_kind' and is_nullable = 'NO'
  ),
  'dataset items support a required source kind and nullable clinical asset reference'
);

select ok(
  exists (
    select 1 from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and t.relname = 'dataset_items'
      and c.conname = 'dataset_items_source_payload_check'
  ),
  'dataset item source payload constraint enforces clinical or synthetic record shape'
);

select ok(
  exists (
    select 1 from pg_indexes
    where schemaname = 'public' and indexname = 'dataset_items_synthetic_record_code_uidx'
  ),
  'synthetic record codes are unique within a dataset'
);

select ok(
  has_function_privilege('authenticated', 'public.create_synthetic_dataset_item(uuid,text,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.create_synthetic_dataset_item(uuid,text,text,text)', 'EXECUTE')
  and exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'create_synthetic_dataset_item'
      and p.prosecdef
      and exists (select 1 from unnest(coalesce(p.proconfig, array[]::text[])) cfg where cfg like 'search_path=%')
  ),
  'synthetic record creation is an authenticated SECURITY DEFINER RPC with a pinned search_path'
);

select ok(
  has_function_privilege('authenticated', 'public.curate_dataset_item(uuid,text,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.create_dataset_release(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.curate_dataset_item(uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.create_dataset_release(uuid)', 'EXECUTE'),
  'curation and dataset release RPCs are authenticated-only'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.dataset_item_curation_events'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.dataset_releases'::regclass)
  and has_table_privilege('authenticated', 'public.dataset_item_curation_events', 'SELECT')
  and has_table_privilege('authenticated', 'public.dataset_releases', 'SELECT')
  and not has_table_privilege('authenticated', 'public.dataset_item_curation_events', 'INSERT')
  and not has_table_privilege('authenticated', 'public.dataset_releases', 'INSERT'),
  'curation history and immutable release manifests are RLS-protected and read-only to clients'
);

select ok(
  position(
    'order by a.revision desc, a.created_at desc, a.id desc'
    in pg_get_functiondef('public.curate_dataset_item(uuid,text,text)'::regprocedure)
  ) > 0
  and position(
    'a.annotator_id = v_item.assigned_to'
    in pg_get_functiondef('public.curate_dataset_item(uuid,text,text)'::regprocedure)
  ) > 0,
  'curation selects the latest revision for the currently assigned researcher'
);

select ok(
  position(
    'order by an.revision desc, an.created_at desc, an.id desc'
    in pg_get_functiondef('public.create_dataset_release(uuid)'::regprocedure)
  ) > 0
  and position(
    'an.annotator_id = i.assigned_to'
    in pg_get_functiondef('public.create_dataset_release(uuid)'::regprocedure)
  ) > 0,
  'release selects the latest revision for the currently assigned researcher'
);

select ok(
  position(
    'dataset_items.status'
    in pg_get_expr(
      (select polwithcheck from pg_policy where polname = 'managers assign items and researchers update own status'),
      'public.dataset_items'::regclass
    )
  ) > 0
  and position(
    'd.status'
    in pg_get_expr(
      (select polwithcheck from pg_policy where polname = 'managers assign items and researchers update own status'),
      'public.dataset_items'::regclass
    )
  ) = 0,
  'researcher item updates check dataset item status rather than dataset status'
);

select ok(
  has_column_privilege('authenticated', 'public.dataset_items', 'assigned_to', 'UPDATE')
  and has_column_privilege('authenticated', 'public.dataset_items', 'status', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.dataset_items', 'source_kind', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.dataset_items', 'structured_payload', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.dataset_items', 'clinical_asset_id', 'UPDATE'),
  'authenticated clients can update assignment and status only'
);

select ok(
  not has_table_privilege('authenticated', 'public.dataset_items', 'TRUNCATE')
  and not has_table_privilege('authenticated', 'public.research_audit_logs', 'TRUNCATE')
  and not has_table_privilege('anon', 'public.dataset_items', 'TRUNCATE'),
  'anonymous and authenticated roles cannot truncate application tables'
);

select ok(
  position(
    'extensions.digest'
    in pg_get_functiondef('public.create_dataset_release(uuid)'::regprocedure)
  ) > 0
  and position(
    'public.digest'
    in pg_get_functiondef('public.create_dataset_release(uuid)'::regprocedure)
  ) = 0,
  'dataset release checksums call pgcrypto digest in the extensions schema'
);

select ok(
  position(
    'The last administrator cannot be demoted'
    in pg_get_functiondef('public.protect_profile_role_changes()'::regprocedure)
  ) > 0,
  'the last administrator cannot demote themselves'
);

select ok(
  position(
    'pg_advisory_xact_lock'
    in pg_get_functiondef('public.protect_profile_role_changes()'::regprocedure)
  ) > 0
  and position(
    'for update'
    in lower(pg_get_functiondef('public.protect_profile_role_changes()'::regprocedure))
  ) > 0,
  'admin demotions serialize before checking the remaining administrator count'
);

select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'enforce_observation_source_asset_consistency'
  )
  and exists (
    select 1 from pg_trigger
    where tgname = 'enforce_environmental_source_asset_consistency'
  ),
  'imported source assets must match owner and case'
);

select ok(
  has_function_privilege('authenticated', 'public.rollback_failed_clinical_import(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.rollback_failed_clinical_import(uuid)', 'EXECUTE'),
  'failed import rollback is an authenticated owner RPC'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'case owners can delete unreleased clinical files'
  )
  and not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname in (
        'case owners can update private clinical files',
        'case owners can delete private clinical files'
      )
  ),
  'owners can delete only unreleased clinical objects'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname in (
        'case owners can read private clinical files',
        'project collaborators can read assigned private clinical files',
        'admins can read private clinical files for review'
      )
  ),
  'authenticated clients cannot select clinical storage objects or mint signed URLs'
);

select ok(
  exists (
    select 1 from storage.buckets
    where id = 'jinox-quarantine-assets'
      and public = false
      and file_size_limit = 10485760
  )
  and not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (
        coalesce(qual, '') like '%jinox-quarantine-assets%'
        or coalesce(with_check, '') like '%jinox-quarantine-assets%'
      )
  ),
  'quarantine bucket is private and has no authenticated storage policies'
);

select * from finish();

rollback;
