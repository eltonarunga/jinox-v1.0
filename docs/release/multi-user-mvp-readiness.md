# JinoX AI — Multi-user MVP readiness checklist

**Purpose:** Maintain one evidence-backed release checklist for deciding whether JinoX has reached a secure, usable multi-user minimum viable platform.

**Status:** In progress — readiness has not yet been demonstrated.
**Owner:** Product/engineering
**Last reviewed:** 2026-12-26
**Target:** Controlled MVP release after all P0 gates pass.

> **Release claim rule:** Do not describe JinoX as a secure, production-ready multi-user platform until the critical acceptance tests in this document have passed in a dedicated staging environment and the evidence is linked here. A completed UI, source-code review, ordinary CI pass, or skipped integration suite is not sufficient.

## 1. Definition of the MVP

JinoX MVP is a research data-operations workspace in which multiple authenticated users can collaborate on authorized projects, manage governed research assets and prepare datasets for evaluation. The initial release is limited to synthetic data until file inspection, de-identification, legal/ethics, storage, access, and incident controls are independently verified for the relevant project.

The MVP includes:
- User authentication and secure session handling.
- Project/workspace membership and server-side role authorization.
- Tenant and project data isolation.
- Private asset storage and controlled access.
- Core project, dataset, asset review, and research preparation workflows.
- Auditability, operational monitoring, recovery procedures, and onboarding documentation.

The MVP does **not** claim a deployed clinical decision-support system, live clinical inference, real-patient-data readiness, a complete annotation workforce platform, production dataset delivery, or an operational model-training platform unless those capabilities are separately implemented and verified.

## 2. Status vocabulary

Use only these statuses:
- `Not started`: no implementation or verification evidence recorded.
- `In progress`: work exists but acceptance criteria are not all met.
- `Implemented — unverified`: code exists; required environment or acceptance tests have not passed.
- `Blocked`: cannot safely proceed; state the dependency.
- `Verified`: acceptance criteria passed and evidence is linked.
- `Deferred`: explicitly excluded from this MVP.

Never mark a task complete because a screen exists, a test was skipped, or an implementation was inferred from a filename. Record the date, commit/PR, environment, test identity/role, command or test workflow, result, and evidence link for each verification.

## 3. Release gates and checklist

### Gate A — Identity and multi-user access (P0)
- [ ] Registration, login, logout, session refresh, expiry, and revoked-session behaviour verified.
- [ ] At least two independent staging users can authenticate concurrently.
- [ ] Project owner, principal investigator, researcher, reviewer, viewer, and administrator permissions are explicitly mapped to supported operations.
- [ ] Every protected page, server action, API route, RPC, and storage operation enforces authorization server-side.
- [ ] User A cannot read, modify, enumerate, or infer User B's private project or resources.
- [ ] A user removed from a project loses access, including through previously issued credentials/URLs within the documented revocation model.
- [ ] Role escalation and self-approval/self-review restrictions are tested.
- [ ] Authentication and authorization failures do not leak secrets or sensitive resource existence.

**Evidence required:** dedicated staging authorization workflow results, role matrix, relevant test files, and sanitized logs. Ordinary CI that skips staging tests does not satisfy this gate.

### Gate B — Database, tenant isolation, and migrations (P0)
- [ ] Current deployed schema and migration history are captured from the intended staging project.
- [ ] Historical migration dependencies and legacy tables are reconciled before clean replay is attempted.
- [ ] RLS is enabled and correct for every tenant/project-scoped table.
- [ ] Policies are tested as anon, authenticated unrelated user, each supported project role, and service role where applicable.
- [ ] No permissive legacy policy accidentally OR-combines with restrictive policies.
- [ ] Migration replay succeeds in a disposable staging database from a documented baseline.
- [ ] Migration inventory and schema snapshot are reviewed and stored without credentials or personal data.
- [ ] No remote migration or policy change is performed without an approved migration and explicit deployment step.

**Known hold:** prior source review identified migrations 3–4 referencing legacy `counties`, `model_versions`, and `dataset_snapshots` tables without a verified current creation path. Do not infer the deployed schema or migration history. Reconcile from a sanitized staging export first.

### Gate C — Storage and data protection (P0)
- [ ] Research storage buckets are private by default.
- [ ] Object paths are scoped to the authorized tenant/project and cannot be guessed across tenants.
- [ ] Signed URLs are short-lived, scoped, and tested for expiry and revocation limitations.
- [ ] Upload validation checks content/signature and size server-side; browser MIME/extension checks are not treated as security controls.
- [ ] Malware scanning, quarantine, archive handling, and file inspection limitations are documented and enforced.
- [ ] Sensitive clinical identifiers are not written to application logs, analytics, traces, or error messages.
- [ ] Secrets are server-only, rotated where required, and absent from source, client bundles, logs, and test artifacts.
- [ ] Retention, deletion, backup, restore, and incident response responsibilities are documented.
- [ ] Real patient data remains disabled until legal basis, ethics/consent, de-identification, and technical controls are approved.

### Gate D — Core workflow acceptance (P1)
- [ ] Project creation and membership management work for authorized roles.
- [ ] Dataset metadata and asset intake work with synthetic fixtures.
- [ ] Asset review states and allowed transitions are enforced server-side.
- [ ] Annotation preparation and available review operations work within their documented boundaries.
- [ ] Validation failures are actionable and do not silently discard data.
- [ ] Provenance and required governance metadata are preserved.
- [ ] Dataset split generation is deterministic and prevents subject leakage.
- [ ] Synthetic-only release constraints are enforced and tested.
- [ ] Unsupported workflow stages are labelled as planned/preparation-only, not presented as completed capabilities.

### Gate E — Engineering and operational readiness (P1)
- [x] Clean dependency install succeeds from the lockfile.
- [x] Unit tests pass.
- [x] Type checking passes.
- [x] Lint passes (known non-blocking warnings are documented).
- [x] Production build passes.
- [x] Dependency/security audit passes with critical/high findings failing CI.
- [ ] Staging integration tests run and pass; skipped tests are reported as not run.
- [ ] Production environment variables and deployment configuration are reviewed.
- [ ] Monitoring, alerting, backup, restore, and incident response are exercised or have documented owners and runbooks.
- [ ] A clean-session smoke test is completed against the release candidate.

### Gate F — Controlled release (P1)
- [ ] Privacy notice, terms, data-use boundaries, and contact route are reviewed.
- [ ] User onboarding and project-owner guidance are published.
- [ ] Known limitations and supported workflows are documented.
- [ ] Release notes identify the exact commit and deployment.
- [ ] No unresolved critical/high security issue remains.
- [ ] Product and engineering owners record a go/no-go decision.

## 4. Current baseline (do not overstate)

The following foundations are recorded as implemented in the repository history, but their existence does not itself satisfy the release gates:
- Scientific frontend and major project/dataset/review workspace alignment.
- Supabase Auth, PostgreSQL/RLS, and private-storage integration foundations.
- Project and dataset metadata structures and API routes.
- Asset review queue and review access restrictions.
- Synthetic evaluation metadata validators.
- Deterministic subject-grouped dataset splits and leakage checks.
- Synthetic-only split-key guardrails.
- Research governance and evaluation protocol documentation.
- MedGemma provider configuration/status foundation only; not evidence of a live model endpoint or clinical capability.

**Known unverified/blocking areas:** deployed Supabase schema and migration history; staging RLS and cross-user authorization; storage access/expiry; complete secure file inspection/de-identification; full multi-user end-to-end acceptance; operational recovery evidence.

## 5. Gate A source audit — 2026-12-26

**Review commit:** `f8bfb362d438580245a292f335526ede056edbca`  
**Environment:** Repository source review only; no staging or production authentication was exercised.  
**Result:** Source foundations identified. Gate A remains **In progress**; no acceptance checkbox is verified by this review.

### Identity and role model found in source

The repository has two distinct role layers. Do not collapse them into one permission list. A further source-level risk needs explicit testing: the membership migration permits an owner to delete membership rows while they are an owner, and no last-owner/self-removal guard was found in the reviewed membership migrations. If the project creator removes their own owner membership, project-role helpers and membership-management policies can stop recognizing that creator as an owner, potentially stranding membership administration. Older `owner_id`-based policies still exist on some project tables, so this is not evidence that every project operation becomes inaccessible. Treat it as a source-level authorization/availability defect, not as a confirmed deployed exploit, until reproduced in disposable staging.

| Layer | Values found in source | Intended scope |
|---|---|---|
| Global profile access level | `member`, `researcher`, `clinician`, `admin` | Account profile and global administrator functions |
| Project membership role | `owner`, `principal_investigator`, `researcher`, `reviewer`, `viewer` | Access to one research project and its governed resources |

A global `researcher` profile is not, by itself, proof of membership in a project. A `clinician` profile is not a project role or professional credential verification. The global `admin` role is separate from project ownership. Project owners can manage membership; principal investigators are included in the project-management helper for selected operations but the membership RLS policies reserve add/change/remove operations to owners.

**Complete migration-chain correction:** The initial `20261026_secure_research_mvp.sql` migration creates project-member experiment reads and owner/PI manager policies for experiment creation, consent access, and audit insertion. The later `20261027000000_research_workspace.sql` adds owner-scoped `FOR ALL` policies without dropping the earlier policies. Because permissive RLS policies are OR-combined, the later policies do not narrow the earlier owner/PI/member permissions. The tracked source therefore supports PI dataset registration, experiment create/read, and consent create/read; all project members can read experiment metadata. This is source-chain analysis only, not deployed-policy verification.

**Audit integrity gap:** `research_audit_insert_actor` still permits any authenticated project member to insert arbitrary self-attributed audit rows (and allows null-project rows). The later owner-only insert policy does not narrow it because policies are OR-combined and the earlier policy is not dropped. This means audit logs are not yet reliable provenance for governed events. A direct-insert denial test has been added, but it is expected to fail against the current source until the audit-write architecture and policy are redesigned. A design-only proposal inventories all six tracked writers and compares trigger-based and SECURITY DEFINER approaches: [audit-log integrity remediation](../security/audit-log-integrity-remediation.md). No RLS changes are included or authorized.

### Source findings

| Gate A area | Source evidence | Source-review status | What remains unverified |
|---|---|---|---|
| Sign-in and callback | Google OAuth in `app/login/page.tsx`; authorization-code exchange and cookie handling in `app/auth/callback/route.ts` | Implemented — unverified | Successful staging sign-in, callback cookie persistence, provider failure and concurrent independent accounts |
| Protected pages | `middleware.ts` calls Supabase `auth.getUser()`; protected pages fail closed when auth cannot be verified | Implemented — unverified | Session refresh, expiry, revoked-token behaviour and access after role/membership changes in staging |
| Research API identity | `lib/research-auth.ts` validates the bearer token with `auth.getUser(token)` and reuses that JWT for RLS queries | Implemented — unverified | Live endpoint tests for missing, invalid, expired and revoked tokens; every RPC's deployed authorization |
| Project membership | `20261028205400_annotation_assignment_access.sql` defines membership roles and owner-only membership mutation policies; `20261224002000_harden_project_membership_rls.sql` removes permissive legacy policies | Implemented — unverified | Deployed policy state, positive owner add/change/remove tests, cross-project denial and revocation timing |
| Global profile roles | `20261028001000_profiles_roles_admin.sql` defaults new profiles to `member`, limits profile reads/updates with RLS, and guards role changes with a trigger | Implemented — unverified | Deployed trigger/policy behaviour, admin bootstrap state, role-change auditability and self-demotion recovery |
| Sign-out | `components/site-navigation.tsx` calls `signOut({ scope: "local" })` | Implemented — unverified | Local scope signs out only the current browser session; other device sessions remain active. Refresh-token revocation is best-effort for local scope, and already-issued access JWTs remain valid until expiry. Verify these semantics and define any separate global-revocation requirement in staging |
| Public routes and APIs | `/`, `/login`, `/privacy`, `/terms` are public; `/api/research/*` performs bearer validation; county/environment summary endpoints are unauthenticated read paths | Implemented — unverified | Confirm public datasets contain only approved public information and deployed RLS prevents private data exposure |
| Audit log integrity | `research_audit_insert_actor` permits member-attributed inserts and unscoped inserts; later owner-only policy does not narrow it | Source-level security gap — remediation required | Approve an audit-writer architecture that preserves atomic RPCs while blocking arbitrary direct writes; verify in staging |

The root overview at `/` is public in middleware and currently renders navigation/workflow descriptions rather than user-specific project records. Do not treat the public overview as a private workspace page.

**Session semantics:** The current navigation uses Supabase local sign-out. That clears the current browser session but does not sign out other devices. Supabase documents local refresh-token revocation as best-effort; access tokens already issued remain valid until their `exp` time. This is not necessarily a defect, but the product must document it and staging tests must distinguish refresh-token revocation from access-token expiry. Project membership removal should still be tested against live RLS checks, not inferred from JWT revocation.

### Gate A test coverage gaps identified

The checked-in staging suite `tests/integration/research-access.test.mjs` includes project/dataset visibility for owner, researcher, reviewer and viewer; unrelated-user denial; a principal-investigator negative test for membership promotion and membership changes; assignment visibility; asset access; self-review restrictions; and other research workflow checks.

The following Gate A acceptance evidence is still missing or not established by source review:

- Two independent users authenticating concurrently and being unable to cross-read or infer each other's private project resources.
- Positive owner membership add/change/remove operations, paired with negative tests for every non-owner role; explicit tests that prevent the canonical project creator from demoting or removing their owner membership; a separate ownership-transfer workflow must be designed before creator transfer is supported.
- Session refresh, expiry, local sign-out, other-device session persistence, access-token expiry after refresh-token revocation, and post-membership-removal access behaviour, including the documented effect of already-issued signed URLs.
- A complete endpoint/RPC role matrix for owner, principal investigator, researcher, reviewer, viewer, global admin and unrelated user.
- A reviewed audit-writer architecture and verified policy alignment: current source permits project members to insert arbitrary self-attributed audit rows and permits any authenticated user to insert unscoped audit rows.
- A verified staging run with the full fixture set and zero skipped required tests.
- A confirmed deployed schema/migration inventory and RLS policy state for the staging project.

The dedicated workflow `.github/workflows/staging-integration.yml` requires a large set of staging secrets and fixtures. Ordinary CI may skip integration cases when these are absent; such a green CI result is not Gate A evidence. The staging workflow has not been run as part of this source audit.

### Next Gate A actions

1. Obtain and review a sanitized staging migration-history export and schema snapshot; preserve the existing migration replay hold until legacy dependencies are reconciled.
2. Provision dedicated synthetic staging identities for owner, principal investigator, researcher, reviewer, viewer, global admin, and unrelated user, plus disposable project/dataset/asset fixtures.
3. Generate a forward-only canonical-owner safeguard with `supabase migration new` after staging schema/migration-history reconciliation; the regression test remains gated until the trigger is installed. Review [the audit-log integrity proposal](../security/audit-log-integrity-remediation.md), choose a server-controlled audit-write path that preserves atomic operations, then implement and verify the migration. Extend staging tests for direct table/RPC paths, concurrent user isolation, session expiry/revocation, and the full endpoint/RPC role matrix.
4. Run the strict `jinox-staging` workflow and record the exact run, test count, skipped count, identities/roles, and outcome.
5. Only then update the relevant Gate A checkboxes and status to `Verified`.

No remote Supabase query, migration, RLS change, storage-policy change, or data mutation was performed during this audit.

## 6. Evidence register

Update this table whenever a checklist item changes status.

| Date | Gate / item | Status | Commit / PR | Environment and test identities | Evidence / result | Follow-up |
|---|---|---|---|---|---|---|
| 2026-12-26 | Initial baseline recorded | In progress | main at recorded baseline | Source/history review only | Staging schema, RLS and multi-user tests not verified | Begin Gate A and obtain sanitized staging evidence |
| 2026-12-26 | Gate A identity and access source audit | In progress | `f8bfb362d438580245a292f335526ede056edbca`; audit PR pending | GitHub source review only; no staging identities used | OAuth, middleware, bearer-token helper, role layers, membership policies and staging test definitions inspected. Implementation is not deployment verification; session lifecycle, positive owner membership operations, complete role matrix and cross-user staging isolation remain unverified. | Reconcile staging schema/migration history, provision synthetic fixtures, extend and run strict staging tests |
| 2026-12-26 | Gate A canonical owner-membership invariant | In progress | `fix/project-owner-membership-invariant` | Source audit and regression test added; no staging fixture or remote database used | Added a strict staging test proving the canonical project creator cannot delete or demote their owner membership. The forward-only SQL migration is deliberately deferred: the Supabase CLI is unavailable in this execution environment, and the deployed migration history/schema remains unreconciled. No SQL migration has been committed or applied. | Generate the migration with `supabase migration new` in the local project environment after schema reconciliation; provision `JINOX_TEST_OWNER_INVARIANT_PROJECT_ID`, apply only to disposable staging, then run strict workflow |
| 2026-12-26 | Gate A PI authorization matrix review | In progress | `fix/project-owner-membership-invariant` | Source review; PI test fixtures added but no staging users or DB used | Reviewed the complete tracked migration chain and corrected the effective role matrix: PI can register datasets and manage experiments/consents; all project members can read experiment metadata. Identified a separate audit-integrity gap: any project member can insert self-attributed audit rows, and any authenticated user can insert unscoped rows. Added staging assertions for both direct-write paths. The owner-invariant test is gated and skipped until a trigger migration is installed. Direct audit-insert denial is expected to fail against current source; no RLS migration is included. | Obtain explicit decision on PI scope; reconcile staging schema; then apply/test an approved policy migration in disposable staging |
| 2026-12-26 | Gate A session lifecycle source review | In progress | `fix/project-owner-membership-invariant` | Source and current Supabase documentation review; no staging session was exercised | Current sign-out explicitly uses local scope. Other device sessions remain active; local refresh-token revocation is best-effort; issued access JWTs remain valid until expiry. This is a documented session model, not proof of revocation behaviour in the deployed project. | Add browser/staging coverage for local sign-out, refresh, expiry, other-session persistence and access after membership removal |
| 2026-12-26 | Gate E automated engineering checks | Partially verified | `9faf8ab4f7235ff52f3c3745aaa394666509a49f` / PR #160 | GitHub Actions CI Pipeline run [51970481605](https://github.com/eltonarunga/jinox-v1.0/actions/runs/51970481605) and Dependency Security Audit run [51970481597](https://github.com/eltonarunga/jinox-v1.0/actions/runs/51970481597); no staging identities used | Dependency install, unit tests, type check, lint, production build, and critical/high dependency audit completed successfully. Vercel preview status succeeded. The ordinary CI staging-authorization step is explicitly not run; this is not staging/RLS evidence. | Run the strict staging authorization workflow with all required disposable fixtures; separately complete operational, monitoring, recovery, and clean-session smoke-test evidence |

## 7. Session handoff protocol

At the beginning of every JinoX engineering session, the coding AI must:

1. Read this document, `AGENTS.md`, `.github/copilot-instructions.md` (if present), `planning.md`, and `tasks.md`.
2. Inspect the current branch, commit, working tree, open PRs, and relevant CI state before proposing changes.
3. Map the requested work to one or more checklist IDs/gates. If it does not support an MVP gate, identify it as post-MVP or ask before expanding scope.
4. Inspect the actual implementation and tests. Do not rely on prior summaries as proof of current code.
5. Update checklist status only when evidence satisfies the stated acceptance criteria.
6. Add a dated evidence-register entry with commit/PR, test command/workflow, environment, test roles, and result.
7. Carry forward unresolved blockers and the exact next action in the final session summary.

At the end of every session, report:
- Checklist items newly verified (with evidence).
- Items changed but not yet verified.
- Blockers and safety constraints.
- Exact next task and expected verification.
- Whether release status changed. If no gate was fully satisfied, say so.

## 8. Scope and change controls

- Preserve existing backend behaviour and database state unless the user explicitly authorizes a scoped change.
- Do not inspect or mutate production data as a substitute for staging tests.
- Do not apply remote Supabase migrations, alter RLS, or change storage policies without an approved migration and explicit authorization.
- Use synthetic fixtures and dedicated staging identities.
- Do not claim staging or production verification based on unit tests or source inspection.
- Keep PRs focused, preserve newer main-branch work, and require CI plus relevant staging evidence before merge.
- Treat clinical AI, real patient-data ingestion, training execution, and model serving as separately governed post-MVP capabilities.
