# Research audit-log integrity remediation proposal

**Status:** Design proposal only — not implemented or authorized for database deployment.  
**Scope:** `public.research_audit_logs` and every tracked function that writes to it.

## Finding

The tracked migration chain creates two permissive INSERT policies:

- `research_audit_insert_actor` allows any authenticated user to insert an audit row when `actor_id = auth.uid()` and either `project_id IS NULL` or the caller is a project member.
- `owners write research audit logs` allows an owner to insert rows for their project.

PostgreSQL combines permissive policies with OR. The second policy does not narrow the first, and the first policy is never dropped. The effective tracked source therefore allows project members to append arbitrary self-attributed action/resource claims and allows any authenticated user to append unscoped rows. The table has no authenticated UPDATE or DELETE policy, but append-only does not establish provenance.

This is a source-chain finding only. The deployed migration history and remote effective policies have not been inspected.

## Current writer inventory

The tracked migrations contain six explicit `INSERT INTO public.research_audit_logs` call sites:

| Function | Security mode in tracked source | Current dependency |
|---|---|---|
| `create_research_project_with_audit` | SECURITY INVOKER | Direct authenticated audit INSERT policy |
| `register_research_dataset_with_audit` | SECURITY INVOKER | Direct authenticated audit INSERT policy |
| `create_research_experiment_with_audit` | SECURITY INVOKER | Direct authenticated audit INSERT policy |
| `record_research_consent_with_audit` | SECURITY INVOKER | Direct authenticated audit INSERT policy |
| `curate_dataset_item` | SECURITY DEFINER | Function owner inserts the audit row |
| `create_dataset_release` | SECURITY DEFINER | Function owner inserts the audit row |

Do not simply drop the member INSERT policy: the four SECURITY INVOKER RPCs would fail their audit INSERT and roll back their resource transaction. Do not assume the owner-only policy is restrictive while the earlier policy survives.

## Required properties

1. Authenticated clients cannot insert arbitrary rows directly into `research_audit_logs`, whether project-scoped or unscoped.
2. A successful governed operation and its audit event commit or roll back together.
3. Actor identity is derived from the authenticated request, never trusted from a caller-supplied actor field.
4. Project/resource association is validated server-side; callers cannot log an event against another project or arbitrary resource.
5. Audit action names and details are generated from the operation, not accepted as unrestricted caller input.
6. Authenticated clients cannot update or delete audit history.
7. The existing owner/PI permissions and project isolation remain unchanged.
8. Logs exclude patient content, tokens, secrets, and unnecessary personal identifiers.

## Remediation approaches to evaluate

### Option A — audited database triggers for resource writes

Use narrowly scoped trigger functions for the resource insert events currently logged by the four invoker RPCs. The trigger derives actor and resource identity from the row and request context, inserts the corresponding audit row in the same transaction, and is not callable as a general RPC. Remove the explicit audit INSERT statements from those four RPCs to avoid duplicate events. Keep the already SECURITY DEFINER curation/release functions as controlled writers only after reviewing their role checks and function ownership.

**Advantages:** Resource and audit rows remain atomic; the client never receives direct audit-table INSERT permission; actor/resource fields can be derived from database state.

**Risks to review:** Trigger coverage and duplicate-event prevention; trigger function ownership/search path/privileges; delete/update events; migration compatibility; whether every operation has enough trusted context to produce an accurate event.

### Option B — SECURITY DEFINER audited RPCs

Convert each relevant SECURITY INVOKER RPC into a SECURITY DEFINER function with a fixed search path and explicit authentication, project-role, resource-association, and input checks. Revoke direct table INSERT from authenticated users and remove both permissive audit INSERT policies. Do not rely on RLS to protect statements executed by a function owner.

**Advantages:** Explicit operation-level authorization and audit payloads remain together in one transaction.

**Risks to review:** Every check currently supplied by RLS must be reimplemented correctly; function owner and grants become security-critical; each RPC needs adversarial tests for cross-project IDs, role changes, malformed values, and unauthenticated calls.

## Recommended path — Option A, with a bounded hybrid

The preferred design is **database-triggered audit writes for the four SECURITY INVOKER resource-creation operations**, while retaining the two SECURITY DEFINER curation/release writers after their function ownership and authorization checks are independently reviewed.

This is a design decision for the next migration review, not permission to deploy. It preserves the existing invoker/RLS boundary for resource creation and moves audit provenance to trusted database code.

### Trigger contract

Install one narrowly scoped trigger function for INSERT events on:

| Source table | Actor derived from row | Project | Fixed event | Safe details only |
|---|---|---|---|---|
| `research_projects` | `NEW.owner_id` | `NEW.id` | `project.created` | `research_area` |
| `research_datasets` | `NEW.created_by` | `NEW.project_id` | `dataset.registered` | `modality`, `source_type`, `consent_basis` |
| `research_experiments` | `NEW.created_by` | `NEW.project_id` | `experiment.created` | `status` |
| `research_consents` | `NEW.created_by` | `NEW.project_id` | `consent.recorded` | `consent_status`, `language` |

The function must:

- Run as a tightly controlled SECURITY DEFINER trigger function with `SET search_path = ''`; schema-qualify every relation and helper.
- Derive the request actor from `auth.uid()` and reject null actors or a mismatch with the row's trusted `owner_id`/`created_by` value.
- Derive project and resource IDs from `NEW`; do not accept action, actor, project, resource, or details from caller input.
- Use a fixed table-to-event mapping and an explicit safe-details allowlist. Do not copy participant codes, clinical notes, labels, image paths, tokens, or patient data.
- Be installed as an AFTER INSERT trigger, so the resource write and audit row commit or roll back in the same transaction.
- Live in a non-exposed schema where the staging API configuration permits it. Revoke function execution from `PUBLIC`, `anon`, and `authenticated` after trigger creation; verify it is not callable through the Data API.
- Reject unsupported trigger tables rather than silently writing a generic event.

Replace the four SECURITY INVOKER RPC definitions in the forward migration so they no longer insert audit rows themselves. Their resource INSERTs remain SECURITY INVOKER and continue to be governed by existing RLS. The triggers then produce exactly one audit event for each resource insert, including inserts that do not originate from those RPCs.

### Forward-only migration sequence

1. Reconcile the sanitized staging schema and migration history before authoring SQL. The tracked history has conflicting `CREATE TABLE IF NOT EXISTS` definitions for `research_audit_logs` (including `resource_id` type and nullability differences). The migration must target the reconciled deployed shape, not assume either historical definition won.
2. Generate the migration with `supabase migration new` in the local repository after that reconciliation. Do not hand-invent a timestamped migration filename or edit historical migrations.
3. Create the private trigger function, add the four AFTER INSERT triggers, and replace the four invoker RPC definitions without their direct audit INSERT statements.
4. Drop both permissive policies: `research_audit_insert_actor` and `owners write research audit logs`. Revoke direct INSERT privileges from `PUBLIC`, `anon`, and `authenticated`; retain only the intended audit SELECT policy and append-only protections.
5. Retain `curate_dataset_item` and `create_dataset_release` only after confirming their actual owner, SECURITY DEFINER status, fixed search path, explicit caller/role/resource checks, and restricted EXECUTE grants. Their database-owner writes must remain atomic with their curation/release records.
6. Run local migration replay and SQL lint/advisors only against a reconciled disposable local database, then apply to disposable staging and run the strict staging workflow. No production or remote project is in scope.

**Important schema blocker:** the two earliest research migrations both create `research_audit_logs` with materially different column definitions, and the later file uses `CREATE TABLE IF NOT EXISTS`. Until the actual staging table definition, constraints, grants, policy list, function owners, and migration history are exported and reconciled, a deployable migration cannot be safely generated. The draft must not guess the `resource_id` type.

### Rollback and operational considerations

- A rollback must restore a known-good set of the four RPC definitions, triggers, function privileges, audit INSERT grants, and policies as one reviewed operation. Do not restore the permissive member policy as a quick fix.
- Before cutover, verify no other tracked or deployed function writes to `research_audit_logs` beyond the six inventoried call sites.
- Verify one-and-only-one event for each successful resource operation and zero resource/audit rows after a rejected transaction.
- Preserve the two controlled SECURITY DEFINER writers only if their function owners and role checks pass staging review. A SECURITY DEFINER declaration alone is not proof of safety.


## Acceptance tests before a migration can be approved

- Project member direct INSERT with their own actor ID is denied.
- Unrelated authenticated user direct INSERT with `project_id = NULL` is denied.
- Unauthenticated direct INSERT is denied.
- Owner project creation and owner/PI dataset registration, experiment creation, and consent recording each succeed and create exactly one corresponding audit row (no missing or duplicate events).
- The trigger derives actor/project/resource identity from the authenticated request and inserted row; mismatched or missing actors are rejected.
- Project member, unrelated authenticated user, and unauthenticated direct INSERT attempts are denied.
- Failed resource writes create neither a resource row nor an audit row.
- Curation and release operations retain their existing authorization checks and create exactly one corresponding audit row.
- Cross-project and mismatched resource identifiers are rejected.
- Authenticated UPDATE and DELETE remain denied.
- Strict staging tests pass against a disposable staging project after the migration; ordinary CI skips do not count as evidence.

## Deployment constraints

- Generate a forward-only migration only after a sanitized staging schema and migration-history export are reconciled.
- Test the migration against a disposable staging project first.
- No production or remote Supabase migration is authorized by this proposal.
- Record exact migration version, deployed schema evidence, test identities/roles, and workflow run before changing the MVP checklist status.


## Source review of the two retained SECURITY DEFINER writers

A follow-up read of `20261107000000_dataset_curation_releases.sql` confirms the tracked definitions have several important controls:

| Function | Tracked source controls | Remaining verification |
|---|---|---|
| `curate_dataset_item(uuid, text, text)` | `SECURITY DEFINER`; `SET search_path = ''`; actor derived from `auth.uid()` and null actor rejected; decision and rationale bounded; item and dataset selected through their relationship and locked; caller must be project manager or reviewer; include decision additionally requires eligible dataset rights/status, accepted annotation, approved asset with checksum, open case with consent/ethics basis, and an independent accepted review. Audit details contain the decision and curation-event ID. | Actual function owner; effective EXECUTE grants and inherited privileges; deployed definition; staging tests for every allowed and denied role, cross-project IDs, and atomic rollback. |
| `create_dataset_release(uuid)` | `SECURITY DEFINER`; `SET search_path = ''`; actor derived from `auth.uid()` and null actor rejected; dataset row locked; caller must pass `research_can_manage_project`; dataset rights/status checked; manifest includes only eligible accepted items with approved assets, checksums, current accepted annotations, and consent/ethics status; release and audit event are written in the same function transaction. | Actual function owner; effective EXECUTE grants and inherited privileges; deployed definition; staging tests for owner/PI versus other roles, cross-project IDs, concurrency, and atomic rollback. |

Both functions explicitly revoke execution from `PUBLIC` and `anon`, then grant execution to `authenticated`. The source therefore supports retaining them provisionally as authenticated RPCs with in-function role checks; this is not evidence that the deployed function owners or effective grants are correct. The migration must inspect those properties in the sanitized staging export and test the deployed functions before removing direct table INSERT access.

This review does not change the preferred trigger-based design for the four SECURITY INVOKER resource-creation RPCs. It narrows the remaining review work for the two SECURITY DEFINER writers; it does not close the audit-integrity finding.
