# Evaluation registry schema and RLS proposal

**Review type:** Source-only architecture and database design  
**Reviewed branch:** `main`  
**Status:** Proposal only — not an approved migration  
**Database access:** None; no hosted Supabase project was queried or changed  
**Data scope:** Synthetic fixtures for future staging verification; no patient-data ingestion or model execution

## Executive decision

JinoX has the beginnings of a governed research data lifecycle, but not yet a reproducible model-evaluation registry.

The existing `dataset_releases` table and `create_dataset_release` RPC provide a useful immutable eligibility-manifest boundary. The manifest captures approved dataset-item and asset references, recorded asset checksums, and the accepted annotation identity/schema version. The release RPC applies consent/status checks, serializes workflow writes, stores a SHA-256 digest, and writes an audit event. The release manifest is explicitly not a data export or model-ready package.

The existing `research_experiments` table is a lightweight project log. It stores an optional dataset reference, free-text hypothesis/method/notes, model version, status, and a JSONB metrics object. It does not bind a run to an immutable release digest, exact split, protocol version, code commit, dependency lock, preprocessing version, model artifact digest, or execution configuration.

**Recommendation:** Keep `research_experiments` as a high-level research log. Design a separate, normalized evaluation registry that references immutable dataset releases and stores exact split, protocol, model, code, dependency, preprocessing, and metric lineage. Keep held-out test membership in a separately protected relation. Do not add SQL migrations until the baseline reconciliation and authorization design gates below are satisfied.

## 1. Current source facts

### 1.1 Existing data model

| Existing object | What source currently establishes | Limitation for evaluation |
|---|---|---|
| `research_projects` | Project ownership and project metadata | Project membership/role checks are separate from evaluation-specific access |
| `research_project_members` | Owner, principal investigator, researcher, reviewer, viewer roles | No dedicated evaluation-custodian role |
| `research_datasets` | Project-scoped dataset metadata, modality, source type, consent basis, license and status | A dataset row is not a frozen release |
| `dataset_items` | Links a dataset to clinical assets and workflow state | Does not itself represent a versioned evaluation split |
| `dataset_annotations` / `annotation_reviews` | Versioned annotation records and review decisions | Annotation schema/revision needs to be bound by each release/evaluation protocol |
| `dataset_item_curation_events` | Append-only include/exclude/remediation history | Latest curation decision is a release eligibility input |
| `dataset_releases` | Immutable JSONB eligibility manifest, record count and manifest SHA-256 | Not a data package, split manifest, or evaluation registry |
| `research_experiments` | Basic experiment log and JSONB metrics | Not sufficient for exact reproducibility |

The release workflow uses the latest included curation decision, approved asset state, recorded asset checksum, eligible case status/consent, current assigned annotation revision, and latest accepted review. It writes the release and its audit event transactionally. Later migrations serialize release creation against annotation writes.

### 1.2 Existing authorization model

The source defines current-user project-role helpers:

- `research_current_user_has_project_role(project_id, roles)`
- `research_is_project_member(project_id)`
- `research_can_manage_project(project_id)`

These helpers are `SECURITY DEFINER`, stable, and use an empty `search_path`. Current project roles are owner, principal investigator, researcher, reviewer and viewer. Owners and principal investigators are project managers; reviewers have specific annotation-review/curation capabilities; researchers have assigned-item annotation access.

Dataset release manifests are readable by project members. Direct writes to curation-history and release tables are revoked from authenticated clients; the intended write path is through controlled RPCs. Curation history and release manifests are protected against update/delete.

This existing project-level access is not sufficient for split membership. A project member who can read the release manifest must not automatically receive the held-out test partition or test labels.

### 1.3 Migration baseline is a hard blocker

The current migration inventory records 20 timestamped migrations and identifies a non-self-contained clean-install chain. Migrations `20261027001000_remove_unverified_demo_data.sql` and `20261027002000_remove_unverified_metadata_defaults.sql` reference legacy `dataset_snapshots`, `model_versions` and `counties` tables that have no current timestamped creation path. Two of those tables are still referenced by current API handlers. The deprecated `supabase/schema.sql` must not be used as a bootstrap workaround.

The first two research migrations also contain non-reconciling `CREATE TABLE IF NOT EXISTS` definitions with different columns, constraints, defaults and foreign-key behavior. The effective historical definition may differ from the later declaration. Any future schema work must be forward-only and must account for already-deployed environments.

This proposal does not resolve those baseline dependencies. The migration inventory remains a source-level finding; hosted migration history and schema have not been inspected.

## 2. Proposed logical data model

The following is a design target, not executable DDL. Names and exact column types must be reviewed against the reconciled staging schema before implementation.

### 2.1 `research_evaluation_protocol_versions`

One immutable row per protocol version.

| Field | Purpose |
|---|---|
| `id` | Stable protocol-version UUID |
| `project_id` | Owning research project |
| `protocol_key` | Opaque task/protocol identifier |
| `version` | Explicit semantic or controlled version |
| `schema_version` | Version of the protocol-manifest structure |
| `protocol_manifest` | Structured task definition, intended use, inclusion/exclusion rules, reference standard, annotation schema, endpoint and metric definitions |
| `protocol_sha256` | Canonical digest of the protocol manifest |
| `created_by`, `created_at` | Provenance |
| `approved_by`, `approved_at` | Independent approval provenance; only approved versions enter the registry in the first iteration |

Constraints: unique `(project_id, protocol_key, version)` and valid digest. Draft authoring remains outside the evaluation registry; registration occurs only after protocol approval. Registered protocol content is immutable. A change to task, labels, reference standard, cohort rules or metric definition creates a new version. Suspension/retirement is recorded as an append-only audit event rather than rewriting protocol content. Do not place patient notes, names, raw identifiers or free-form case narratives in the protocol manifest.

### 2.2 `research_evaluation_splits`

One immutable split definition tied to one exact dataset release and one approved protocol version.

| Field | Purpose |
|---|---|
| `id` | Split UUID |
| `project_id` | Authorization boundary |
| `dataset_release_id` | FK to existing immutable `dataset_releases` |
| `dataset_manifest_sha256` | Exact release digest captured at split creation |
| `protocol_version_id` | FK to exact protocol version |
| `algorithm`, `algorithm_version` | Deterministic split method and implementation version |
| `seed` | Reproduction seed |
| `ratios` | Requested train/validation/test ratios |
| `split_sha256` | Canonical digest over split metadata and ordered membership |
| `created_by`, `created_at` | Provenance; successful creation atomically locks the split |

A split must be rejected if the referenced release digest no longer matches, the protocol is not approved, the release belongs to another project, or membership contains records outside the release. Split content and membership are immutable after creation; invalidation is recorded as an append-only event/audit entry.

### 2.3 `research_evaluation_split_members`

One row per released dataset item assigned to one partition.

| Field | Purpose |
|---|---|
| `split_id` | FK to split |
| `dataset_item_id` | Reference to a member of the exact release |
| `partition` | Train, validation or test |
| `created_at` | Assignment provenance |

Required uniqueness: `(split_id, dataset_item_id)`. The split creation transaction must verify exact release coverage, no duplicate assignment, non-empty required partitions, and subject-level separation.

**Confidentiality rule:** split membership is not ordinary project metadata. Do not embed test membership in a manifest readable by all project members. Store membership separately with stricter RLS and expose train/validation membership only through an explicitly authorized delivery path. Test membership and labels should be accessible only to an independent evaluation custodian or tightly controlled evaluation RPC after the evaluation is locked.

**Subject-linkage rule:** the current source must be checked for a reliable participant-level linkage before real-data splits are attempted. Do not assume one clinical case equals one person unless that invariant is proven. For real data, derive a project-scoped subject grouping key inside a trusted server-side process; never put names, national IDs, phone numbers, participant codes or raw case identifiers into split manifests. A keyed digest remains linkable pseudonymous data and must be protected as confidential. If reliable participant linkage is unavailable, patient-level separation cannot be claimed.

### 2.4 `research_evaluation_runs`

One immutable lineage record per evaluation execution.

| Field | Purpose |
|---|---|
| `id`, `project_id` | Run identity and authorization |
| `dataset_release_id`, `dataset_manifest_sha256` | Exact release reference |
| `split_id`, `split_sha256` | Exact partition reference |
| `protocol_version_id`, `protocol_sha256` | Exact task/reference/metric protocol |
| `model_provider`, `model_revision` | Provider and immutable model revision |
| `model_artifact_sha256` | Digest of the actual model artifact or approved model package |
| `code_commit` | Full source commit SHA |
| `dependency_lock_sha256` | Digest of dependency lockfile |
| `preprocessing_version` | Versioned preprocessing pipeline |
| `configuration_sha256` | Digest of non-secret run configuration |
| `random_seed` | Execution seed |
| `environment` | Controlled runtime/container descriptor, not secrets |
| `started_at`, `completed_at` | Execution timestamps |
| `created_by`, `created_at` | Actor and provenance |

Do not persist API keys, tokens, raw prompts, source images, signed URLs, patient identifiers, free-text clinical notes, genomic sequences, or private object-storage paths in this record. Keep model artifacts and data packages in private storage with separate authorization; store only stable artifact IDs and checksums here.

A run must reference exact release, split and protocol versions. A mutable experiment row may be linked as optional context, but it must not replace the immutable lineage record.

### 2.5 `research_evaluation_run_events` and `research_evaluation_metrics`

Use append-only event and metric rows rather than one unconstrained JSONB field.

- Run events: run ID, event type (created, started, completed, failed, invalidated), actor, timestamp, and a tightly allow-listed details object.
- Metrics: run ID, metric code/version, numeric value, denominator, unit, optional confidence interval bounds, and optional pre-approved subgroup code.
- Unique metric identity should include run ID, metric code/version and subgroup key.
- Reject non-finite values, invalid denominators, invalid interval ordering, duplicate metric keys and metrics not declared by the approved protocol.
- Suppress or aggregate small subgroup cells under a pre-approved threshold. Do not create arbitrary free-text subgroup labels.

For the first governed benchmark, aggregate metrics may be sufficient. Per-record predictions, labels and error examples should remain in a separately governed private artifact store, not in the general project tables.

## 3. Authorization and RLS proposal

### 3.1 Role separation

Add an `evaluation_custodian` role only if the project adopts independent held-out evaluation. This requires a forward-only migration to update the role constraint and role helper allow-list, plus a review of membership-management policy. Do not silently reuse `reviewer`: current reviewer privileges relate to annotation review and curation, not independent model evaluation.

| Role | Protocols | Split metadata | Train/validation membership | Test membership/labels | Run metadata and aggregate metrics |
|---|---|---|---|---|---|
| Owner / PI | Create and approve under project governance | Create and lock | Authorized | Only if explicitly designated custodian; otherwise metadata only | Read; manage run lifecycle |
| Evaluation custodian | Approve/retire versions | Create and lock | Authorized | Authorized through controlled path | Record/verify final evaluation |
| Researcher / model developer | Read approved protocol | Read non-sensitive metadata | Train/validation only | No access before locked evaluation | Read own run metadata; no test labels |
| Reviewer | Read protocol for assigned governance task | Metadata only | No default access | No default access | Read approved aggregate outputs if authorized |
| Viewer | Read approved project-level summaries | No membership | No | No | Approved aggregate summaries only |
| Unrelated user / anon | None | None | None | None | None |

The owner/PI should not automatically be treated as an independent evaluator if the same person develops or tunes the model. A project must record the evaluation custodian assignment and any conflicts of interest.

### 3.2 Table privileges and policies

- Enable RLS on every new table.
- Revoke all privileges from `PUBLIC` and `anon`.
- Revoke direct `INSERT`, `UPDATE` and `DELETE` from ordinary authenticated clients for immutable protocol, split, run-event, metric and split-membership records.
- Grant only the minimum required `SELECT` privileges, with RLS scoped through the owning project and exact role.
- Do not use a broad `FOR ALL` policy for convenience. PostgreSQL permissive policies are OR-combined; an older permissive policy must be explicitly dropped before a narrower policy can take effect.
- Keep split-membership RLS stricter than the existing project-member read policy on `dataset_releases`.
- Do not expose the service-role key or use it in browser code.

### 3.3 Write RPCs

Prefer a small, explicit set of transactional RPCs:

1. `create_evaluation_protocol_version`
2. `create_locked_evaluation_split`
3. `create_evaluation_run`
4. `record_evaluation_run_event`
5. `record_evaluation_metrics`
6. `get_training_validation_membership`
7. `get_locked_test_membership` — evaluation-custodian-only, never callable by model developers

For any `SECURITY DEFINER` function: set `search_path = ''`, schema-qualify every object, derive actor from `auth.uid()`, reject unauthenticated calls, explicitly check the project role and exact release/protocol ownership, revoke execute from `PUBLIC` and `anon`, and grant execute only to `authenticated`. RLS remains defense in depth; a definer function must perform its own authorization checks.

Writes to the registry and corresponding `research_audit_logs` entry should be atomic. Audit details must contain only opaque resource IDs, event codes, checksums and safe aggregate metadata.

## 4. Integrity invariants

The future migration/RPC implementation must enforce:

- The release belongs to the same project and the stored release checksum equals the immutable `dataset_releases.manifest_sha256`.
- Every split member is present in the exact release manifest; no unknown, duplicate or omitted item.
- Every item has exactly one partition.
- No subject group spans train, validation and test. This must be checked using a verified participant linkage, not guessed from case IDs.
- Test membership is locked before any model tuning or test-set inspection.
- The protocol version and metric definitions are approved and immutable before run creation.
- A run captures full code, model, dependency, preprocessing, configuration, environment and seed lineage.
- A completed run cannot be edited in place; corrections create a new run or an explicit invalidation event.
- Metric names and subgroup dimensions are protocol-defined, values are finite, denominators positive, and uncertainty bounds valid.
- No secrets or patient-level content are copied into registry rows, logs, public manifests or audit details.

## 5. Required tests before a migration can be approved

Use distinct synthetic staging identities: owner, principal investigator, evaluation custodian, researcher/model developer, reviewer, viewer and unrelated user.

| Test | Expected result |
|---|---|
| Unrelated user guesses protocol, split, run or member UUID | No row access |
| Researcher reads approved protocol | Allowed |
| Researcher attempts to read test split membership | Denied |
| Researcher requests train/validation membership | Allowed only through scoped RPC |
| Evaluation custodian requests locked test membership | Allowed and audited |
| Reviewer tries to create or lock a split | Denied unless separately assigned custodian |
| Wrong-project release or protocol attached to split | RPC rejects |
| Release checksum mismatch | RPC rejects |
| Duplicate, missing or unknown split member | RPC rejects |
| Subject group appears in multiple partitions | RPC rejects |
| Direct insert/update/delete to immutable registry tables | Denied |
| Run references stale or unapproved protocol | RPC rejects |
| Model developer tries to read test labels or prediction artifacts | Denied |
| Duplicate metric, non-finite value, zero denominator or invalid CI | RPC rejects |
| Run or protocol mutation after lock/completion | Denied; new version/run required |
| Every create/lock/run/metric action | Matching audit event committed atomically |

The existing integration suite supports a strict staging mode that fails when required synthetic fixtures are absent. Extend that pattern for these tests; do not count skipped integration tests as evidence of authorization correctness.

## 6. Migration and rollout gates

1. **Baseline reconciliation:** resolve the missing legacy-table creation path and non-reconciling early research-table definitions documented in the migration inventory. Obtain approved staging migration history; do not infer it from filenames.
2. **Identity/linkage review:** confirm the source of participant-level linkage and approve a privacy-preserving grouping mechanism. If unavailable, block patient-level split claims.
3. **Role review:** approve the evaluation-custodian role and conflict-of-interest rules.
4. **Schema review:** review foreign keys, indexes, append-only triggers, RLS, grants, function ownership, search paths and data-retention behavior.
5. **Disposable replay:** replay the full reviewed chain in a disposable Supabase environment with synthetic records.
6. **Strict staging authorization:** run all role-specific positive and negative tests with distinct accounts and no skipped fixtures.
7. **Application alignment:** only after the database boundary is verified, add UI/API actions for protocols, splits and evaluation runs.
8. **Production decision:** separate explicit approval after staging evidence, ethics/governance review, data-controller review and operational rollback planning.

## 7. Explicit non-goals

This proposal does not:

- edit or reorder historical migration files;
- add a migration or alter any existing database object;
- query or change remote Supabase state;
- create a real-data split or store patient identifiers;
- expose held-out test records to researchers;
- implement model training, live inference, diagnostic outputs or a clinical workflow;
- assert that current dataset releases are model-ready exports;
- restore or recreate the deprecated `supabase/schema.sql` baseline.

## Decision

**Proceed only with source-level design review. Hold schema implementation and all database operations** until migration-baseline reconciliation, participant-linkage verification, role approval and disposable staging replay are complete.

The immediate engineering state is: synthetic dataset metadata validation and deterministic subject-grouped splitting are implemented; the governed, persistent evaluation registry remains a proposed next phase.
