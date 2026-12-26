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

## Recommendation for the next design review

Compare both approaches against all six writer call sites. Prefer a narrowly scoped server-controlled write path that removes authenticated direct INSERT without weakening current project-role boundaries. Do not choose a hybrid until each writer's trust boundary and transactional behaviour are documented.

## Acceptance tests before a migration can be approved

- Project member direct INSERT with their own actor ID is denied.
- Unrelated authenticated user direct INSERT with `project_id = NULL` is denied.
- Unauthenticated direct INSERT is denied.
- Owner and PI dataset registration succeeds and creates exactly one corresponding audit row.
- Owner and PI experiment creation succeeds and creates exactly one corresponding audit row.
- Owner and PI consent recording succeeds and creates exactly one corresponding audit row.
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
