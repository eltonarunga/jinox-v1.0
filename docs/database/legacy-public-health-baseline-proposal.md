# Legacy public-health baseline proposal

**Review type:** Source-only baseline design  
**Status:** Proposal only — not an approved migration  
**Database access:** None; no hosted Supabase project was queried or changed  
**Data policy:** No seed rows, no fabricated surveillance values, no restoration of the retired prototype schema

## Executive decision

The migration chain has a clean-replay dependency on three legacy tables: `public.counties`, `public.dataset_snapshots` and `public.model_versions`. The first two are still read by current unauthenticated GET routes through the Supabase anon-key client. The third is referenced only by a historical cleanup migration; the current model-performance endpoint intentionally returns 503 and does not expose legacy metrics.

A minimal, reviewed baseline is preferable to restoring the old `supabase/schema.sql`. That deprecated file must remain a do-not-apply notice. The source does not establish the exact original table definitions, the provenance of any former rows, or whether any existing environment has already applied migrations 3 and 4.

**Recommendation:** establish the target environment's migration history first. If a clean baseline is required, define only the fields used by current read paths and historical cleanup predicates. Enable RLS, grant no write privileges to application clients, and grant public read only after the data owner explicitly approves the underlying aggregate data for public release. The county and dataset-summary API routes now have an application-level fail-closed gate controlled by `JINOX_PUBLIC_AGGREGATE_READS_ENABLED`, which defaults to `false`; this does not replace RLS or least-privilege grants. Do not seed rows. Do not recreate `screenings` or the old anonymous insert policy.

## 1. Source-derived requirements

### 1.1 `public.counties`

Current consumers:

- `GET /api/counties` reads `name, fluoride_ppm, risk_tier, screened_count, referral_rate, source`.
- `GET /api/environment/fluoride?county=...` reads `name, fluoride_ppm, risk_tier, source`.
- Both routes use `lib/supabase.ts`, which creates a Supabase client using the anon key and does not authenticate a user before the read.
- The helper filters out rows without a source, non-finite fluoride values, or a risk tier outside `low | mod | high`.
- The fluoride route returns the recorded source alongside the concentration and derived threshold flags.
- Migration `20261027001000_remove_unverified_demo_data.sql` deletes prototype rows by matching `name`, `fluoride_ppm`, `screened_count` and `referral_rate`.
- Migration `20261027002000_remove_unverified_metadata_defaults.sql` removes defaults from `referral_rate` and `source`.

The current read contract therefore requires these fields:

| Field | Inferred type | Evidence / caveat |
|---|---|---|
| `name` | text | Selected, ordered and case-insensitively queried by the API; unique county names are required for `maybeSingle()` |
| `fluoride_ppm` | numeric | Selected and converted to a finite number; cleanup predicates use decimal values |
| `risk_tier` | text | Application accepts only `low`, `mod` or `high` |
| `screened_count` | integer or nullable integer | Returned as an optional count; cleanup predicates compare integer-like values |
| `referral_rate` | text or nullable text | API type is string; historical cleanup predicates use values such as `18%` |
| `source` | nullable text | Required by the current helper before a row is exposed; migration 4 removes its default |

These are minimum consumer-derived requirements, not confirmation of the original production schema. The precise precision/scale, nullability, source citation structure, update provenance and historical constraints remain unverified.

### 1.2 `public.dataset_snapshots`

Current consumer:

- `GET /api/dataset/summary` reads the latest row ordered by `captured_at` descending.
- `lib/supabase.ts` selects `record_count, counties_covered, modalities, license, captured_at`.
- The API exposes these aggregate fields without user authentication.
- Migration `20261027001000_remove_unverified_demo_data.sql` deletes one exact unverified sample row by `record_count`, `counties_covered` and `modalities`.
- Migration `20261027002000_remove_unverified_metadata_defaults.sql` removes the default from `license`.

| Field | Inferred type | Evidence / caveat |
|---|---|---|
| `record_count` | non-negative integer | Returned as total records; cleanup predicate compares an integer |
| `counties_covered` | non-negative integer | Returned as geographic coverage count |
| `modalities` | text array | Returned as `string[]`; cleanup predicate compares a text array |
| `license` | nullable text | Returned with an unspecified fallback; its default is explicitly removed |
| `captured_at` | timestamp with time zone | Used to select the latest snapshot |

A stable row identifier and creation timestamp may be appropriate for a new baseline, but neither is established by the current read contract. Confirm whether the original table had an ID or whether `captured_at` was its ordering key before finalizing DDL.

### 1.3 `public.model_versions`

Current source references:

- Migration `20261027001000_remove_unverified_demo_data.sql` deletes a prototype model row by `version`, `auc`, `min_subgroup_auc`, `sensitivity` and `specificity`.
- The current `GET /api/model/performance` route intentionally returns 503 and does not expose legacy rows as validated performance metrics.
- No current application read/write consumer was identified in the source paths reviewed.

If the historical cleanup migration must remain replayable, a compatibility table would need at least those predicate columns. Their precise numeric types, constraints, additional fields and former ownership are unknown. This table must not be populated with prototype values or exposed through the Data API.

Preferred decision: retain only a locked compatibility relation if migration-history evidence shows it is needed. Otherwise, after reconciling all environments, consider a reviewed strategy to retire the historical cleanup dependency. Do not silently restore a public model registry.

### 1.4 `public.screenings`

No current route or migration consumer was identified. Do not recreate this table as part of the baseline. The deprecated schema's anonymous insert policy must not return.

## 2. Proposed minimal logical baseline

This is a field inventory for review, not executable SQL.

### `counties`

- Required consumer fields: `name`, `fluoride_ppm`, `risk_tier`, `screened_count`, `referral_rate`, `source`.
- Require a unique county-name key or unique normalized-name index so `maybeSingle()` cannot return ambiguous rows.
- Constrain `risk_tier` to the values actually accepted by the API.
- Validate non-negative fluoride and screening values only after confirming accepted units and historical data semantics.
- Keep `referral_rate` and `source` nullable; do not invent defaults.
- Store a source reference and update provenance only after the data owner chooses a documented citation format.
- No inserts, updates or deletes from browser/client roles.

### `dataset_snapshots`

- Required consumer fields: `record_count`, `counties_covered`, `modalities`, `license`, `captured_at`.
- Require non-negative counts and a non-null capture timestamp.
- Keep `license` nullable and do not invent a default.
- Define whether snapshots are append-only. The API selects the latest snapshot, so a new capture should normally create a new row rather than overwrite historical counts.
- No inserts, updates or deletes from browser/client roles.

### `model_versions` compatibility option

- If retained solely for migration replay, include only the historical cleanup predicate columns initially: `version`, `auc`, `min_subgroup_auc`, `sensitivity`, `specificity`.
- Enable RLS and revoke all privileges from `PUBLIC`, `anon` and `authenticated`.
- Do not grant SELECT to the application or add a route that exposes old metrics.
- Do not seed the historical sample row; migration 3 is specifically intended to remove that exact unverified row.
- Reassess whether this table is still needed after environment-history reconciliation.

## 3. Public read decision

The two current read routes are unauthenticated and use the Supabase anon key. If the data owner approves the county surveillance aggregates and dataset summary for public release, the baseline may enable RLS and grant only `SELECT` to `anon` and `authenticated` on the approved tables.

That approval must cover:

- provenance and reliability of the fluoride surveillance records;
- lawful publication of county-level measurements and screened/referral counts;
- source attribution and update responsibility;
- the meaning and permitted publication of dataset counts, modalities and license metadata;
- correction, expiry and withdrawal procedures.

If public release is not approved, do not grant anon SELECT and keep `JINOX_PUBLIC_AGGREGATE_READS_ENABLED=false`. The routes return 503 before querying Supabase. If release is later approved, first review source/provenance and rights, then explicitly enable RLS and narrowly grant SELECT to the approved roles; only then may the server-side flag be enabled. Do not use the service-role key to bypass RLS for these endpoints.

Public read does not imply public write. No public or authenticated client insert/update/delete policies are proposed.

## 4. Migration-order and history constraints

The historical cleanup migration runs before the later current workflow migrations. Creating these tables only in a new migration at the end of the chain would not make a clean replay succeed: migrations 3 and 4 would already have failed.

A pre-cleanup baseline migration is possible only after confirming migration history and the migration runner's treatment of earlier versions. If any target environment has already recorded migrations 3 or 4, adding an earlier migration may conflict with deployed history or create divergent schemas.

Before choosing a path:

1. Obtain the approved staging migration-history export and exact version/checksum list.
2. Determine whether the retired schema bootstrap was ever applied outside migration tracking.
3. Compare the actual staging objects and grants with the source-derived field inventory.
4. Decide whether to add a pre-cleanup baseline, or retire/rework the historical cleanup dependencies through a reconciled forward-only strategy.
5. Do not rename or edit migrations that may already have been applied.
6. Do not mark migrations applied based only on filenames or expected objects.

The separate migration inventory document records additional blockers: early research-table definitions do not reconcile, duplicate timestamp triggers exist, and the original migration version formats differ.

## 5. Required tests

Use a disposable Supabase environment and synthetic records only.

- Clean replay stops at no missing relation or column.
- `counties` returns only source-attributed rows with valid values and unique names.
- Anonymous read is allowed only if public release was explicitly approved; otherwise it is denied and the API fails closed.
- Anonymous and authenticated writes to both public-health tables are denied.
- The latest dataset snapshot is selected deterministically by timestamp plus a stable tie-breaker.
- The exact unverified demo cleanup predicates remove only their intended synthetic fixture rows.
- `model_versions` is unreadable and unwritable by `anon` and `authenticated` if retained.
- No `screenings` table or anonymous insert policy is created.
- RLS state, grants, policies, triggers and function privileges match the approved baseline.

Do not count skipped integration tests as proof. The strict staging workflow must run with the required synthetic fixtures and fail when they are absent.

## 6. Current fail-closed application control

The three unauthenticated aggregate-read routes (`/api/counties`, `/api/environment/fluoride`, and `/api/dataset/summary`) check `JINOX_PUBLIC_AGGREGATE_READS_ENABLED` before making a Supabase request. Only the exact string `true` enables the read path. Missing, blank, false-like, or differently cased values keep the routes disabled with HTTP 503 and `Cache-Control: no-store`. The environment template sets the flag to `false`. This control prevents accidental API publication but does not authorize public release or replace database RLS/grants. A production enablement requires an explicit data-owner release decision and a separate database access review.

## 7. Explicit non-goals

- No schema migration is included in this proposal.
- No hosted database or migration-history table was queried.
- No existing or historical records were read, modified, deleted or seeded.
- No public-health values, sources, licences or dataset counts are asserted as accurate.
- No old model-performance result is restored or exposed.
- No deprecated prototype schema is restored.
- No production migration, data operation or deployment is authorized.

## Decision

**Hold baseline implementation until migration history and data-release approval are known.** The current application depends on `counties` and `dataset_snapshots`, but its public read routes do not prove that the underlying data is approved for publication. `model_versions` is a migration-compatibility question, not a live model registry. The minimal schema and grants should be finalized only after the exact staging migration history and data-owner decision are available.
