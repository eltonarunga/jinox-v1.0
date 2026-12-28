-- Dedicated staging-only probe for the default-privilege migrations.
-- Run as postgres against a disposable/synthetic staging project.
-- This creates no application rows and drops all probe objects in the same transaction.

DO $$
DECLARE
  probe_table constant text := '__jinox_default_privilege_probe_table_20261228';
  probe_sequence constant text := '__jinox_default_privilege_probe_sequence_20261228';
  probe_function constant text := '__jinox_default_privilege_probe_function_20261228';
  table_ref text := format('public.%I', probe_table);
  sequence_ref text := format('public.%I', probe_sequence);
  function_ref text := format('public.%I()', probe_function);
BEGIN
  EXECUTE format('CREATE TABLE public.%I (id bigint)', probe_table);
  EXECUTE format('CREATE SEQUENCE public.%I', probe_sequence);
  EXECUTE format(
    'CREATE FUNCTION public.%I() RETURNS integer LANGUAGE sql AS %L',
    probe_function,
    'SELECT 1'
  );

  -- anon and authenticated must not inherit any table privilege.
  IF has_table_privilege('anon', table_ref, 'SELECT')
     OR has_table_privilege('anon', table_ref, 'INSERT')
     OR has_table_privilege('anon', table_ref, 'UPDATE')
     OR has_table_privilege('anon', table_ref, 'DELETE')
     OR has_table_privilege('anon', table_ref, 'TRUNCATE')
     OR has_table_privilege('anon', table_ref, 'REFERENCES')
     OR has_table_privilege('anon', table_ref, 'TRIGGER')
     OR has_table_privilege('anon', table_ref, 'MAINTAIN')
     OR has_table_privilege('authenticated', table_ref, 'SELECT')
     OR has_table_privilege('authenticated', table_ref, 'INSERT')
     OR has_table_privilege('authenticated', table_ref, 'UPDATE')
     OR has_table_privilege('authenticated', table_ref, 'DELETE')
     OR has_table_privilege('authenticated', table_ref, 'TRUNCATE')
     OR has_table_privilege('authenticated', table_ref, 'REFERENCES')
     OR has_table_privilege('authenticated', table_ref, 'TRIGGER')
     OR has_table_privilege('authenticated', table_ref, 'MAINTAIN') THEN
    RAISE EXCEPTION 'API role inherited a table privilege on a new postgres-owned object';
  END IF;

  -- anon and authenticated must not inherit sequence privileges.
  IF has_sequence_privilege('anon', sequence_ref, 'SELECT')
     OR has_sequence_privilege('anon', sequence_ref, 'UPDATE')
     OR has_sequence_privilege('anon', sequence_ref, 'USAGE')
     OR has_sequence_privilege('authenticated', sequence_ref, 'SELECT')
     OR has_sequence_privilege('authenticated', sequence_ref, 'UPDATE')
     OR has_sequence_privilege('authenticated', sequence_ref, 'USAGE') THEN
    RAISE EXCEPTION 'API role inherited a sequence privilege on a new postgres-owned object';
  END IF;

  -- PUBLIC EXECUTE must be removed for new functions; this checks inherited access too.
  IF has_function_privilege('anon', function_ref, 'EXECUTE')
     OR has_function_privilege('authenticated', function_ref, 'EXECUTE') THEN
    RAISE EXCEPTION 'API role inherited EXECUTE on a new postgres-owned function';
  END IF;

  -- Preserve the intended server-side defaults for service_role.
  IF NOT has_table_privilege('service_role', table_ref, 'SELECT')
     OR NOT has_table_privilege('service_role', table_ref, 'INSERT')
     OR NOT has_sequence_privilege('service_role', sequence_ref, 'USAGE')
     OR NOT has_function_privilege('service_role', function_ref, 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role lost expected default access';
  END IF;

  EXECUTE format('DROP FUNCTION public.%I()', probe_function);
  EXECUTE format('DROP SEQUENCE public.%I', probe_sequence);
  EXECUTE format('DROP TABLE public.%I', probe_table);
END $$;
