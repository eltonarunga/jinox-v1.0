# Supabase migration inventory and baseline reconciliation

**Review type:** source-only  
**Reviewed branch:** `main`  
**Reviewed:** 2026-12-24  
**Scope:** all committed SQL migration files, the deprecated schema path, and migration workflow documentation  
**Database access:** none; no staging or production database was queried or changed

## Executive finding

A field-level follow-up proposal for the missing legacy baseline is documented in [legacy public-health baseline proposal](legacy-public-health-baseline-proposal.md). It is source-derived and does not authorize a migration, public data release, or database operation.

The repository currently contains **20 timestamped migration files**. The unversioned `supabase/schema.sql` is now only a deprecation notice; it is not a schema snapshot and must not be applied.

The migration chain is **not yet a self-contained clean-install sequence**. In particular, migrations `20261027001000_remove_unverified_demo_data.sql` and `20261027002000_remove_unverified_metadata_defaults.sql` reference `public.dataset_snapshots`, `public.model_versions`, and `public.counties`, but no current timestamped migration creates those tables. The old schema file that once described them has been replaced by a do-not-apply notice. A clean replay therefore needs a reviewed, versioned baseline or a separately approved decision to retire/rework those legacy public-health operations.

Do not apply the migration directory to an empty or remote database until that baseline dependency is resolved. Do not restore or execute the deprecated schema file as a workaround. This is a source-level finding, not a claim about any hosted database's actual state.

## Repository inventory

The following list reflects the current ordered migration directory.

| Order | Migration | Main responsibility / dependency |
|---:|---|---|
| 1 | `20261026_secure_research_mvp.sql` | Creates the initial research projects, project memberships, datasets, experiments, consents, audit logs, membership helpers, creator-owner trigger, timestamp helper, indexes and initial RLS. Requires Supabase Auth and `pgcrypto`. |
| 2 | `20261027000000_research_workspace.sql` | Adds/redeclares research workspace structures, indexes, timestamp triggers and owner policies. It now uses `research_touch_updated_at()` from migration 1; its `CREATE TABLE IF NOT EXISTS` declarations do not reconcile the earlier table definitions. |
| 3 | `20261027001000_remove_unverified_demo_data.sql` | Deletes narrowly matched prototype rows from `dataset_snapshots`, `model_versions` and `counties`. Requires those legacy tables and expected columns to exist before execution. |
| 4 | `20261027002000_remove_unverified_metadata_defaults.sql` | Drops defaults from `counties.referral_rate`, `counties.source` and `dataset_snapshots.license`. Requires the same legacy baseline tables/columns. |
| 5 | `20261027003000_multimodal_data_intake.sql` | Creates clinical cases, assets, observations and environmental measurements; adds RLS and private Storage bucket/object policies. Requires Auth and Supabase Storage. |
| 6 | `20261027004000_clinical_assessment_genetics.sql` | Creates clinical assessments and metadata-only genetic-risk study records; depends on clinical cases and Auth. |
| 7 | `20261027005000_restrict_clinical_upload_mime_types.sql` | Tightens the existing `jinox-clinical-assets` bucket's privacy, size and MIME settings; depends on bucket provisioning by migration 5. |
| 8 | `20261027005500_idempotent_clinical_record_imports.sql` | Adds source-asset/source-row references and uniqueness indexes to clinical observations and environmental measurements. |
| 9 | `20261028001000_profiles_roles_admin.sql` | Creates profiles, role helpers, Auth user trigger/backfill, role-change protection, RLS and grants; depends on Supabase Auth. |
| 10 | `20261028002000_dataset_annotation_workflow.sql` | Creates dataset items, annotation revisions and annotation reviews; depends on research datasets, clinical assets and Auth. |
| 11 | `20261028205400_annotation_assignment_access.sql` | Adds project-role helpers, owner membership backfill, item assignment, revised RLS and column grants. |
| 12 | `20261028220000_atomic_research_audit.sql` | Adds atomic RPCs for project, dataset, experiment and consent operations with audit records. |
| 13 | `20261104000000_operational_annotation_workflow.sql` | Enforces approved-asset eligibility and adds atomic annotation save/review RPCs. |
| 14 | `20261105000000_asset_intake_governance.sql` | Adds MIME validation and asset-intake guard trigger; restricts direct asset updates and Storage uploads. |
| 15 | `20261106000000_asset_review_workflow.sql` | Creates immutable asset-review history and administrator review RPC. |
| 16 | `20261107000000_dataset_curation_releases.sql` | Creates curation events and immutable dataset release manifests; adds curation/release RPCs and removes direct review inserts. |
| 17 | `20261124000000_enforce_current_annotation_revisions.sql` | Replaces review and release RPCs so review/release use the current annotation revision. |
| 18 | `20261125000000_bind_annotation_to_current_assignment.sql` | Adds reassignment protection and replaces curation, review and release RPCs to bind actions to the current assignee. |
| 19 | `20261125001000_serialize_dataset_release_with_annotation_writes.sql` | Replaces release, curation and review RPC definitions to serialize release creation against workflow writes. |
| 20 | `20261224002000_harden_project_membership_rls.sql` | Drops legacy permissive project-membership policies whose OR-combined behavior could bypass later owner-only restrictions. The intended policies from migration 11 remain authoritative. |

## Findings requiring action

### 0. The missing legacy tables are not all equally obsolete

A follow-up source trace confirms that two of the legacy tables are still used by current API handlers through `lib/supabase.ts`:

| Table | Current consumer | Access needed | Baseline/security decision |
|---|---|---|---|
| `public.counties` | `GET /api/counties` and `GET /api/environment/fluoride` | Read-only access for the server-side anon-key client | Retain only source-attributed aggregate surveillance fields; enable RLS and grant public/anon read only if the data is approved for public release. No public insert/update/delete. |
| `public.dataset_snapshots` | `GET /api/dataset/summary` | Read-only access for the server-side anon-key client | Retain aggregate counts, modalities, licence and capture time; enable RLS and grant public/anon read only if approved. No public writes. |
| `public.model_versions` | Migration 3 cleanup predicate only; `GET /api/model/performance` intentionally returns 503 and explicitly refuses to expose legacy rows as validated metrics | No application read/write access | Either retain a locked compatibility table so the historical cleanup migration can replay, or redesign the legacy cleanup migration only after migration-history reconciliation. Do not expose old metrics. |
| `public.screenings` | No current route or migration consumer identified | None | Do not recreate. The retired prototype schema's anonymous insert policy must not return. |

This changes the baseline decision: `counties` and `dataset_snapshots` are active read dependencies, not disposable remnants. A clean install needs their schema and deliberate read policies. The source code does not establish that any existing county readings or dataset snapshots are accurate, licensed, or approved for public release; the baseline must not seed or invent records. Public read access is a policy choice that requires data-owner approval, not a default inferred from the former schema. The three unauthenticated aggregate-read routes now fail closed with HTTP 503 unless `JINOX_PUBLIC_AGGREGATE_READS_ENABLED=true`; the default environment template keeps this flag false. This application guard does not replace RLS or grants.

The old `model_versions` table is different: the current model-performance endpoint is intentionally disabled, so a table retained only to satisfy the old cleanup migration must have RLS enabled and all privileges revoked from `anon` and `authenticated`. The legacy `screenings` table and its anonymous insert policy are outside the supported current workflow and must remain absent.

### 1. Missing versioned baseline for legacy public-health tables

Migrations 3 and 4 still operate on `public.dataset_snapshots`, `public.model_versions` and `public.counties`. The current timestamped migration directory does not create these tables. The former `supabase/schema.sql` prototype contained them, but that file is now a deprecation notice explicitly marked DO NOT APPLY.

This creates a hard clean-replay dependency. Before staging replay, choose and review one of these paths:

- Add a properly scoped, versioned baseline migration for the legacy tables only if they remain part of the supported product and their schema/policies are still required.
- Or, after checking application references and deployment history, replace/remove the legacy data-cleanup/default-alteration migrations through a reviewed forward-only migration strategy.

Do not copy the old schema snapshot into a new migration unchanged. Its former public anonymous insert policy on `screenings` was permissive and needs an explicit security/product decision; no such policy should be recreated by default.

### 2. Early research-table definitions are not reconciled

Migration 1 creates the research tables before migration 2 redeclares several of them using `CREATE TABLE IF NOT EXISTS`. Those later statements do not reconcile columns, constraints, defaults or foreign keys. In a sequential run, migration 1's table definitions win, while later indexes, triggers and policies may still be added.

Source-level differences include:

- `research_projects`: status constraint/default and owner foreign-key delete behavior differ.
- `research_datasets`: migration 1 includes `storage_uri` and `data_dictionary_uri`; migration 2 does not. Consent-basis and license constraints/defaults differ.
- `research_consents`: migration 1 includes project/participant uniqueness and a granted-consent timestamp check that migration 2 omits.
- `research_audit_logs`: migration 1 uses a bigint identity key and nullable project/actor references; migration 2 declares a UUID key and non-null references.

Treat migration 1 as the effective source for those existing table definitions unless an authoritative environment schema proves otherwise. Any schema normalization must be forward-only and must account for already-deployed environments.

### 3. Duplicate timestamp-maintenance triggers remain a cleanup candidate

Migration 1 creates `research_projects_touch_updated_at`, `research_datasets_touch_updated_at`, `research_experiments_touch_updated_at` and `research_consents_touch_updated_at`, using `public.research_touch_updated_at()`.

Migration 2 creates a second set named `set_research_projects_updated_at`, `set_research_datasets_updated_at`, `set_research_experiments_updated_at` and `set_research_consents_updated_at`, also using `public.research_touch_updated_at()`. It drops/recreates only its own `set_...` trigger names. In a sequential run, both trigger sets remain attached to the four tables and both assign `updated_at`.

This is redundant. Consider a forward-only cleanup migration after confirming deployed state and checking that no environment relies on a different trigger set. Do not edit historical migrations that may already have been applied.

### 4. The original migration version formats differ

Migration 1 uses the 8-digit version prefix `20261026`; subsequent files use 14-digit prefixes. Confirm the exact version strings accepted and recorded by the migration runner and each environment. Do not rename an already-applied migration as cosmetic cleanup.

### 5. Migration operations include data and platform-state changes

- Migration 3 contains targeted `DELETE` statements. Validate predicates against an approved snapshot before any execution.
- Migration 4 removes defaults from existing columns.
- Migration 5 creates/configures a private Storage bucket and object policies.
- Migration 7 updates bucket MIME and size configuration.
- Migration 9 backfills profiles from `auth.users` and adds an Auth trigger.
- Later migrations replace RLS policies, grants, triggers and security-definer/invoker RPCs.
- Migration 20 removes two legacy permissive membership policies. Its effect is important because PostgreSQL permissive policies are OR-combined; adding a restrictive policy does not narrow an older permissive policy.

Review each effect against the target environment before execution.

### 6. Application CI is not database migration validation

A passing application build or unit suite does not prove that SQL migrations replay on an empty database or match a deployed schema. Integration tests that skip when required fixtures are absent do not prove authorization behavior. The strict staging workflow must demonstrate that every required synthetic identity and fixture was present and that the tests actually ran.

## Required reconciliation and staging gate

### Phase A — establish environment history

1. Obtain an operator-approved migration-history export for the intended staging project; do not query production as part of this source review.
2. Record exact migration version strings and checksums/commit provenance for every applied migration.
3. Determine whether the old prototype schema was ever applied outside migration tracking, and identify the exact objects it created.
4. Compare staging history with the current 20-file migration directory. Do not mark migrations applied based only on filenames.

### Phase B — define the canonical baseline

1. Decide whether the legacy public-health tables are still supported and required by current routes or APIs.
2. If retained, design a reviewed, versioned baseline for the exact required tables, constraints, indexes, functions, grants and RLS policies. Exclude the obsolete anonymous insert policy unless a separately reviewed use case justifies a replacement.
3. Reconcile the duplicate research-table declarations and document canonical columns, constraints, defaults and foreign-key actions.
4. Verify Auth and Storage prerequisites, the private `jinox-clinical-assets` bucket, MIME/size settings, and applicable `storage.objects` policies.
5. Compare RLS enabled state, all policies, table/column grants, function execute grants, triggers and security-definer search paths.

### Phase C — disposable replay and role validation

Before any staging write:

- Confirm the target is the approved staging project and verify its project reference independently.
- Use a disposable environment or restorable backup and synthetic records only.
- Apply the reviewed baseline and migrations in order, capturing the first failure and migration-history evidence.
- Run SQL-level schema checks and strict role-specific tests with distinct synthetic owner, principal-investigator, researcher, reviewer, viewer, administrator and unrelated identities.
- Exercise project membership changes, annotation revision/reassignment, asset approval, curation and release concurrency.
- Confirm tests executed rather than skipped; capture logs and compare the resulting schema and migration history with the expected state.
- Stop on unexpected existing data, schema drift, failed migration, unexpected cost or unclear ownership.

No production access, production migration, production data operation or manual production deployment is part of this plan. A remote staging run requires its own explicit authorization and environment credentials.

## Current decision

**Hold clean replay:** the legacy public-health tables required by migrations 3–4 have no current versioned creation path. The deprecated `supabase/schema.sql` must not be used to fill that gap. Resolve the baseline dependency and duplicate research-table definitions before staging replay.

**Source-level hardening merged:** migration 20 removes the stale permissive membership policies. This does not establish that hosted databases have received the migration or that role behavior has been verified remotely.

## Review limitations

- Repository source was inspected on `main`; hosted database schemas and migration-history tables were not queried.
- No migration was executed or tested locally in this review.
- The document does not certify SQL syntax, runtime behavior, remote policy correctness or production parity.
- The current `supabase/README.md` remains the operational source-of-truth guidance for migration use and explicitly prohibits using `schema.sql` as a bootstrap.
