# JinoX AI — Multi-user MVP readiness checklist

**Purpose:** Maintain one evidence-backed release checklist for deciding whether JinoX has reached a secure, usable multi-user minimum viable platform.

**Status:** In progress — readiness has not yet been demonstrated.
**Owner:** Product/engineering
**Last reviewed:** 2026-12-28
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

**Execution sequence:** Use the [product finalization execution plan](product-finalization-execution-plan.md) for the dependency order across environment isolation, database reconciliation, safe intake, audit integrity, workforce operations, and controlled dataset delivery.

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
- [ ] MFA/assurance-level requirements are defined for sensitive operations and enforced server-side/database-side where supported; non-step-up sessions are denied in staging tests.

**Evidence required:** dedicated staging authorization workflow results, role matrix, relevant test files, and sanitized logs. Follow [the strict staging authorization runbook](../testing/strict-staging-authorization-runbook.md) to provision synthetic fixtures, configure protected environment secrets, execute the manual fail-closed workflow, and record results. Ordinary CI that skips staging tests does not satisfy this gate.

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

**Audit-log integrity source finding — 2026-12-27 (P1):** The tracked migration chain contains a permissive INSERT policy path for `research_audit_logs`. In `20261026_secure_research_mvp.sql`, policy `research_audit_insert_actor` allows an insert when `actor_id = auth.uid()` and the row has no project or the caller is a project member. `20261027000000_research_workspace.sql` adds `owners write research audit logs` but does not drop the earlier policy; because permissive RLS policies are OR-combined, the owner policy does not narrow the member-level policy path. **Whether authenticated members can exercise this path depends on effective table privileges**: no tracked migration grants `INSERT` on this table to `authenticated`, and RLS policies do not grant table privileges. An untracked project-level grant or default privilege may exist, but it has not been inspected. Therefore this is a P1 policy/grant reconciliation blocker, not a confirmed direct-insert capability or deployed exploit. The effective deployed schema, policies, grants, and migration history remain unverified. **Do not treat audit-log integrity as verified or merge/apply a policy fix until staging schema, migration history, and effective grants are reconciled.** The source finding and privilege caveat are recorded in [PR #168](https://github.com/eltonarunga/jinox-v1.0/pull/168), merged as `c675408bf19d96533fe008dddb472b6e6ec7b176`. A trigger-backed remediation proposal and strict staging probes remain in [PR #160](https://github.com/eltonarunga/jinox-v1.0/pull/160), which is open, diverged from `main`, and not safe to merge as-is. Neither PR changes the deployed policy or proves effective grants.

**Operational audit coverage status — 2026-12-28:** Audit is not wholly absent. It is a tracked prerequisite (including the operational-audit coverage work recorded in PR #71) and the current source contains selected audit-event foundations for research and curation/release operations. However, complete event coverage across collection, curation, assignment, annotation, review, consent withdrawal, release, and export; tamper resistance; effective write privileges; atomicity; and end-to-end staging verification have not been established. Track JX-013 as **In progress — partial foundations; end-to-end coverage and integrity unverified**, not as either “no audit exists” or “audit complete.” The direct-write concern above remains a separate policy/grant reconciliation blocker.

### Gate C — Storage and data protection (P0)
- [ ] Research storage buckets are private by default.
- [ ] Object paths are scoped to the authorized tenant/project and cannot be guessed across tenants.
- [ ] Signed URLs are short-lived, scoped, and tested for expiry and revocation limitations.
- [ ] Upload validation checks content/signature and size server-side; browser MIME/extension checks are not treated as security controls.
- [ ] Malware scanning, quarantine, archive handling, and file inspection limitations are documented and enforced.
- [ ] Sensitive clinical identifiers are not written to application logs, analytics, traces, or error messages.
- [ ] Secrets are server-only, rotated where required, and absent from source, client bundles, logs, and test artifacts.
- [ ] Preview, staging, and production environment credentials are isolated; Preview deployments cannot access production Supabase data.
- [ ] Uploads enter a private quarantine area; unscanned or failed files cannot receive ordinary signed URLs or enter approved datasets.
- [ ] File processing is modality-aware: DICOM and medical images are not passed through generic CDR transformations that could alter clinically relevant pixels or metadata.
- [ ] Retention, deletion, backup, restore, and incident response responsibilities are documented.
- [ ] Real patient data remains disabled until legal basis, ethics/consent, de-identification, and technical controls are approved.

**Gate C source-audit note — 2026-12-27:** The tracked migration chain creates a private clinical-assets bucket and constrains upload metadata, but the original owner-scoped Storage-object UPDATE and DELETE policies remain after the later intake-hardening migration. This may allow a user to replace or remove a registered object while its metadata/review history remains. The finding is source-only; effective staging policies are unverified. See [Storage access and asset-integrity source audit](../testing/storage-access-source-audit.md). Gate C remains unverified; do not enable real-patient-data intake. PR #180 also added a server-side, default-off guard to the three unauthenticated county/dataset aggregate-read routes. The production deployment is ready and the flag is absent from the Vercel environment inventory, so the application check defaults to disabled. The route responses were not independently smoke-tested from this environment; this does not establish public-release approval or replace RLS.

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

**Gate D source-audit note — 2026-12-27 (reconfirmed 2026-12-28):** Current source includes approved-asset dataset-item creation, queued-only assignment UI that changes only `assigned_to`, draft/save/submit annotation operations, an independent review queue and decision RPC, curation events, and a hashed metadata release manifest. Annotation is therefore partially implemented, not absent. The complete workforce-management system is not implemented; qualification/workload operations, versioned task templates and guidelines, sampling, disagreement handling, adjudication, agreement analytics, export-grade packages, and customer delivery remain incomplete. PR #69 documents controlled export architecture and its mandatory gates; it does not implement file/label packaging or delivery. JX-015 has a metadata-manifest foundation, while JX-016 remains architecture documented / implementation blocked. The seven-case annotation workflow suite and two-session release-concurrency procedure require reconciled staging schema and disposable synthetic fixtures; their documentation is not evidence that they ran. Source review only; no staging database or identities were exercised. Gate D remains unchecked.

### Gate E — Engineering and operational readiness (P1)
- [x] Clean dependency install succeeds from the lockfile.
- [x] Unit tests pass.
- [x] Type checking passes.
- [x] Lint passes (known non-blocking warnings are documented).
- [x] Production build passes.
- [x] Dependency/security audit passes with critical/high findings failing CI.

**Gate E automated-check evidence — 2026-12-27:** The six checks above passed on PR #165 and its merged main commit `f08e18ea39890bcaa73476de73e38ebb54f80ef1`: post-merge CI run `52090599289` completed dependency installation, unit tests, the ordinary integration-test step, type checking, lint, and production build successfully; dependency audit run `52090599325` passed its critical/high vulnerability gate. The integration-test step completing does not establish that remote staging fixtures ran; no strict staging authorization result is claimed. Staging integration, deployment configuration review, monitoring/recovery, and clean-session smoke testing remain unchecked.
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

## 5. Gate A identity and multi-user access source audit — 2026-12-27

**Review basis:** Merged source audit PR [#159](https://github.com/eltonarunga/jinox-v1.0/pull/159), merge commit `89c411b58083c777c80290fe46f66088eec68145`; staging runbook PR [#167](https://github.com/eltonarunga/jinox-v1.0/pull/167), merge commit `5d80ec78ec6b0d459c8ee20fdf54ede364f8dff4`.  
**Environment:** GitHub source review only. No staging identities, staging database, or production authentication were exercised.  
**Result:** Gate A remains **In progress**. Source foundations and test procedures are documented, but deployed authorization and multi-user acceptance are not verified.

### Identity and role model found in source

The repository has two distinct role layers. Do not collapse them into one permission list.

| Layer | Values found in source | Intended scope |
|---|---|---|
| Global profile access level | `member`, `researcher`, `clinician`, `admin` | Account profile and global administrator functions |
| Project membership role | `owner`, `principal_investigator`, `researcher`, `reviewer`, `viewer` | Access to one research project and its governed resources |

A global `researcher` profile is not proof of project membership. A `clinician` profile is not a project role or professional credential verification. The global `admin` role is separate from project ownership.

### Source findings

- Google OAuth is initiated in `app/login/page.tsx`; the callback exchanges the authorization code and handles cookies in `app/auth/callback/route.ts`.
- `middleware.ts` calls Supabase `auth.getUser()`; protected pages fail closed when authentication cannot be verified.
- `lib/research-auth.ts` validates bearer tokens with `auth.getUser(token)` and reuses the user's JWT for RLS-backed queries.
- Project membership roles and owner-only membership mutation policies are defined in the reviewed membership migrations. The hardening migration `20261224002000_harden_project_membership_rls.sql` removes permissive legacy membership policies.
- Global profile roles are defaulted and constrained by `20261028001000_profiles_roles_admin.sql`, including a trigger guarding role changes.
- The navigation uses Supabase `signOut({ scope: "local" })`. This signs out the current browser session; it does not sign out other devices. Refresh-token revocation for local scope is best-effort, and already-issued access JWTs remain valid until expiry. Treat global session revocation as a separate requirement, not as a property of local logout.
- Public routes include `/`, `/login`, `/privacy`, and `/terms`; research APIs validate bearer tokens. Public county/environment summary endpoints require a separate review of the data they expose.

### Authorization and audit-integrity caveats

**Potential owner self-removal:** The reviewed membership policies do not establish a last-owner or canonical-creator self-removal safeguard. If the project creator removes their own owner membership, project-role helpers and membership-management policies may stop recognizing that creator as an owner, potentially stranding membership administration. Older `owner_id`-based policies remain on some tables, so this does not prove every project operation becomes inaccessible. This is a source-level availability/authorization risk, not a confirmed deployed exploit. PR #160 contains a gated regression-test design, but remains open, stale/diverged from `main`, and must not be merged as-is.

**Audit-log provenance:** The tracked migration `20261026_secure_research_mvp.sql` defines `research_audit_insert_actor`, a permissive INSERT policy allowing self-attributed rows when `actor_id = auth.uid()` and the project is null or the caller is a member. The later owner-only policy in `20261027000000_research_workspace.sql` does not narrow that earlier policy because permissive policies are OR-combined. However, no tracked migration grants `INSERT` on this table to `authenticated`; whether the policy path is exercisable depends on effective table privileges/default privileges. This is a policy/grant reconciliation blocker, not a confirmed direct-insert capability or deployed exploit. The source finding and caveat are recorded in [PR #168](https://github.com/eltonarunga/jinox-v1.0/pull/168), merged as `c675408bf19d96533fe008dddb472b6e6ec7b176`. Do not implement or apply a policy fix until sanitized staging schema, migration history, and effective grants are reconciled.

### Staging test coverage and required evidence

The checked-in `tests/integration/research-access.test.mjs` covers several role-based visibility, unrelated-user denial, assignment, asset access, and self-review scenarios. Source presence is not proof those tests have run against a real staging project.

The strict staging workflow is documented in [the strict staging authorization runbook](../testing/strict-staging-authorization-runbook.md). PR #167's runbook inventory was compared with the workflow: all 40 referenced workflow secrets are listed. The runbook requires dedicated synthetic identities and fixtures; it does not claim that a strict run has occurred.

Still required before Gate A can be verified:

- Two independent users authenticating concurrently, with cross-user and cross-project read/write/enumeration denial.
- Positive owner membership add/change/remove tests and explicit denial of canonical project creator self-removal/demotion, after a reviewed safeguard exists.
- A complete endpoint/RPC role matrix for owner, principal investigator, researcher, reviewer, viewer, global admin, and unrelated user.
- Session refresh, expiry, local logout, other-device session persistence, access-token expiry after refresh-token revocation, and post-membership-removal access tests.
- Audit-write architecture and effective privilege/policy reconciliation, including direct-write denial and exactly-one-event assertions for approved operations.
- A strict staging workflow run with all required synthetic fixtures configured and zero skipped required tests.
- A sanitized deployed schema/migration inventory and effective RLS/grant review.

### Next Gate A actions

1. Obtain and review a sanitized staging schema snapshot, applied migration-history export, and effective table grants/RLS policies. Do not use production as a substitute.
2. Resolve legacy migration dependencies and confirm the staging baseline before generating any forward-only migration.
3. Approve and implement the canonical-owner safeguard and audit-writer design only after schema reconciliation; keep tests gated until the corresponding migration is installed on disposable staging.
4. Provision dedicated synthetic staging identities and fixtures, then execute the strict workflow from the runbook.
5. Record the exact workflow run, test count, skipped count, roles/identities, and results. Only then change relevant Gate A checkboxes/status.

**Staging verification blocker — 2026-12-28:** The strict authorization workflow is manual and requires a provisioned, isolated `jinox-staging` environment with a reconciled schema, protected staging-only credentials, and synthetic fixtures. Until those prerequisites exist, the workflow cannot provide meaningful integration evidence; an ordinary CI integration step that completes or skips is not staging verification. Do not run the workflow against production or real patient data.

These identity and access source audits were source-only. A separate, narrowly scoped staging-only default-privilege change and disposable probe were performed on 2026-12-28; see the Gate B evidence-register entry below. No RLS or Storage-policy change was made.

## 6. Evidence register

Update this table whenever a checklist item changes status.

| Date | Gate / item | Status | Commit / PR | Environment and test identities | Evidence / result | Follow-up |
|---|---|---|---|---|---|---|
| 2026-12-26 | Initial baseline recorded | In progress | main at recorded baseline | Source/history review only | Staging schema, RLS and multi-user tests not verified | Begin Gate A and obtain sanitized staging evidence |
| 2026-12-26 | Gate A identity and access source audit | In progress | `f8bfb362d438580245a292f335526ede056edbca`; audit PR pending | GitHub source review only; no staging identities used | OAuth, middleware, bearer-token helper, role layers, membership policies and staging test definitions inspected. Implementation is not deployment verification; session lifecycle, positive owner membership operations, complete role matrix and cross-user staging isolation remain unverified. | Reconcile staging schema/migration history, provision synthetic fixtures, extend and run strict staging tests |
| 2026-12-27 | Gate A identity and multi-user access source audit (updated) | In progress | PR [#170](https://github.com/eltonarunga/jinox-v1.0/pull/170), reviewed head `03a5b485b06810c4f911b2f4434fe8165bfb583b`; source inputs PRs [#159](https://github.com/eltonarunga/jinox-v1.0/pull/159), [#167](https://github.com/eltonarunga/jinox-v1.0/pull/167), [#168](https://github.com/eltonarunga/jinox-v1.0/pull/168) | GitHub source review only; no staging identities, database, or production authentication used | Reconciles global profile roles vs project roles; documents OAuth/middleware/JWT source path, local-only logout semantics, potential owner self-removal lockout, and the audit-log policy/grant distinction. Staging and deployed grants remain unverified. | Review and merge PR #170 after CI/review; obtain sanitized staging schema/history/grants; resolve owner safeguard and audit writer; run strict multi-user staging tests with synthetic fixtures |
| 2026-12-27 | Gate C storage and asset-integrity source audit | In progress | PR [#162](https://github.com/eltonarunga/jinox-v1.0/pull/162), merged as `6e17b696f4e7b18c78709d580bc1c2c9fa0ef275` | GitHub source review only; no Supabase project queried and no storage objects touched | Tracked migrations leave owner-scoped Storage-object UPDATE/DELETE policies after metadata hardening; browser MIME/extension checks are not content inspection. Effective deployed policies, overwrite/delete behaviour, signed URL expiry, malware scanning and de-identification remain unverified. | Reconcile staging Storage policies/grants; add disposable-object tests; implement forward-only policy migration after schema review; keep real-data intake disabled |
| 2026-12-27 | Gate D annotation workflow source review | In progress | PR [#163](https://github.com/eltonarunga/jinox-v1.0/pull/163), merged as `75c754ea595afdcf9e4764ed6db5b441c18c5aca` | GitHub source review only; no staging database or identities used | Confirmed state-neutral queued assignment UI, draft/save/submit, independent review RPC, curation events, and hashed metadata release manifest. Current frontend boundary is implemented, but direct DB status grants remain in source; complete workforce, task-template, QA/adjudication, export and delivery operations are incomplete. Staging workflow and release-concurrency tests are documented but not executed in this review. | Reconcile staging schema; implement reviewed status-write migration; run annotation and release concurrency suites with disposable synthetic fixtures; scope remaining M2/M3 workflow work |
| 2026-12-27 | Gate E automated engineering checks | Implemented — verified in CI | PR [#164](https://github.com/eltonarunga/jinox-v1.0/pull/164), head `e8382198cd0e2d4a927e45ef609c43624757fe56` | GitHub Actions CI; no staging identities or database used | Locked dependency install, unit tests, type check, lint, production build and critical/high dependency audit passed (CI run `52084316986`; audit run `52084316962`). Ordinary CI integration step is not treated as staging evidence because fixtures may be absent. | Run strict staging workflow with required fixtures; review deployment configuration; document and exercise monitoring, backup/restore, incident response; complete clean-session smoke test |
| 2026-12-27 | Gate E post-merge verification | Implemented — verified in CI | PR [#165](https://github.com/eltonarunga/jinox-v1.0/pull/165), merged main commit `f08e18ea39890bcaa73476de73e38ebb54f80ef1`; evidence correction PR [#166](https://github.com/eltonarunga/jinox-v1.0/pull/166) | GitHub Actions CI; no staging identities or database used | Post-merge CI run `52090599289` passed install, unit tests, ordinary integration step, type check, lint and production build; dependency audit run `52090599325` passed. Integration-step completion does not prove staging fixtures executed; no strict staging result is claimed. | Run strict staging workflow with required fixtures; complete deployment configuration, monitoring/recovery and clean-session checks |
| 2026-12-27 | Gate E post-merge verification for PR #169 | Implemented — verified in CI | PR [#169](https://github.com/eltonarunga/jinox-v1.0/pull/169), merged main commit `569f4f956726adfe65d0ab5b7b179c1d0eeb85d2` | GitHub Actions CI and dependency audit; no staging identities or database used | Post-merge CI run `52095557049` passed unit tests, ordinary integration step, type check, lint and production build; dependency audit run `52095556993` passed; Vercel commit status succeeded. Ordinary integration-step completion does not prove staging fixtures executed. | Run the strict staging workflow with required fixtures; complete deployment configuration, monitoring/recovery and clean-session checks |
| 2026-12-27 | Audit-log integrity source finding documented and merged (P1) | Blocked — source-level issue; deployed state unverified | PR [#168](https://github.com/eltonarunga/jinox-v1.0/pull/168), merged as `c675408bf19d96533fe008dddb472b6e6ec7b176` | GitHub source review and post-merge GitHub Actions/Vercel checks; no staging identities or database used | Docs-only finding and privilege caveat merged. Post-merge CI run `52095079248` passed unit tests, type check, lint and production build; dependency audit `52095079210` passed; Vercel status succeeded. Ordinary integration step completion does not prove staging fixtures ran. No Supabase schema, policy, grant, storage, or data changes. | Reconcile staging schema/history and effective grants; implement a reviewed forward-only audit writer migration; prove direct inserts are denied and approved RPC operations create exactly one valid audit event in disposable staging |
| 2026-12-27 | Proposal-aligned AI for Science roadmap merged and post-merge verified | Documentation complete; release gates unchanged | PR [#171](https://github.com/eltonarunga/jinox-v1.0/pull/171), merge commit `fe3015dde412936642a6c6605791788f96720cf4` | GitHub Actions post-merge CI run [52117807002](https://github.com/eltonarunga/jinox-v1.0/actions/runs/52117807002), dependency audit [52117806921](https://github.com/eltonarunga/jinox-v1.0/actions/runs/52117806921), and Vercel status for the merge commit [fe3015d](https://vercel.com/kaziraio/jinox-v1/5ug2xra3GgqDqsGvpfCsuDV1MNBz); no staging identities or database used | Documentation roadmap merged. Post-merge unit tests, ordinary integration step, type check, lint, production build, dependency audit, and the merge-commit Vercel deployment passed. The ordinary integration step does not prove strict staging fixtures ran. No application, Supabase, schema, migration, RLS, grant, Storage, or patient-data changes. | Keep all six research layers gated by their documented prerequisites; continue Gate A–F MVP verification independently of the research roadmap |
| 2026-12-28 | Product finalization execution plan and review corrections | In progress — no release gate verified | PR [#175](https://github.com/eltonarunga/jinox-v1.0/pull/175), initial review head `d3a1a76873b242c47289aafa9e7e4b2e0d9bf6fd`; follow-up head `315ae315069bf030beaf8e92b2bb649ad78deaab`; latest clarification commit `4c5fbb85fcc9215bf8279f54b1c0237dbc8803f3` | GitHub source review, Actions CI, dependency audit, and Vercel Preview only; no Supabase/staging identities or database used | The earlier head CI run `52295786885` passed unit tests, ordinary integration step, type check, lint, Next.js build, and Docker image build; dependency audit `52295786995` passed. Follow-up head `315ae31` CI run `52296820414` passed unit tests, ordinary integration step, type check, lint, Next.js build, and Docker image build; dependency audit `52296820101` passed; Vercel Preview succeeded. The ordinary integration step does not prove strict staging fixtures ran. Recheck confirms JinoX remains a prototype: annotation and review foundations are partial, complete workforce operations are not implemented, PR #69 is export architecture documentation rather than package delivery, JX-013 audit coverage is tracked with partial foundations but remains unverified end to end, and staging provisioning/schema reconciliation remain hard blockers. Codex review found a malformed Gate D checklist bullet on `315ae31`; it has been separated in the follow-up. No release gate is verified. | Complete CI/Preview/Codex review on the latest clarification commit; merge only after findings are cleared. Provision and reconcile dedicated staging before any strict integration claim; keep real patient data disabled and private database inventory out of public docs. |

| 2026-12-28 | Gate B — PostgreSQL default-privilege hardening probe (narrow scope) | Verified | PR [#176](https://github.com/eltonarunga/jinox-v1.0/pull/176), merged as `e8bd14e1c1e69f5caf6fca485b108b38c39aa180`; reproducible probe added in PR [#179](https://github.com/eltonarunga/jinox-v1.0/pull/179) | Dedicated staging project alias `jinox-staging`; migration/probe executor `postgres`; privilege assertions for `anon`, `authenticated`, and `service_role`; main project untouched | Applied migrations `20261228140838_harden_postgres_public_default_privileges` and `20261228141116_harden_postgres_function_execute_default_privileges`. Ran [the sanitized staging probe](../testing/staging-default-privilege-probe-2026-12-28.sql): a synthetic table, sequence, and function were created and dropped in one transaction. `anon` and `authenticated` had no inherited table, sequence, or function access; `service_role` retained SELECT/INSERT, sequence USAGE, and function EXECUTE. No application rows were inserted. | This verifies only defaults for future objects created by `postgres`; it does not verify existing-object grants, all object owners, application migration replay, RLS, Storage, or the strict multi-user role matrix. Resolve the legacy baseline and run the strict staging workflow with synthetic identities before marking Gate B/A verified. |

| 2026-12-28 | Gate C — Public aggregate data release guard | Implemented — unverified | PR [#180](https://github.com/eltonarunga/jinox-v1.0/pull/180), merged as `0b97d0c3de070fbb279f09de569c8d51a2fa836c` | Production Vercel deployment ready; environment inventory inspected; no Supabase database changes | `/api/counties`, `/api/environment/fluoride`, and `/api/dataset/summary` now fail closed before Supabase access unless the server-side flag is exactly `true`. The unit test for absent/false-like values passed CI. The flag is absent from Vercel project environment variables and therefore evaluates false. Direct HTTP smoke tests could not be completed from this execution environment, so runtime route responses remain unverified. | Keep the flag disabled; complete an authorized route smoke test, verify data provenance/publication rights and database RLS/grants before any public release |
| 2026-12-29 | Gate B/D — Synthetic closed-loop local acceptance | Implemented — unverified on staging | PR [#184](https://github.com/eltonarunga/jinox-v1.0/pull/184), merged as `0c022da1963846dce996ee2af73f356b729fb1ea` | Disposable local Supabase; synthetic owner, researcher, reviewer, and unrelated identities | Clean migration replay, pgTAP security tests, and `scripts/ci/local-synthetic-closed-loop.mjs` passed in CI. This is local disposable evidence, not dedicated staging verification. | Apply reviewed migrations to `jinox-staging` after credentials are available; run strict staging authorization with synthetic fixtures |
| 2026-12-29 | Gate C — Last-admin, import rollback, and source-asset integrity | Implemented — unverified on staging | PR [#185](https://github.com/eltonarunga/jinox-v1.0/pull/185), merged as `bb49f8021027bd346a938c8391c7acf5a5cdf9ed` | Disposable local Supabase; concurrent local admin demotion probe | Migration `20261229214500_enforce_admin_import_and_source_asset_integrity.sql` passed CI replay. Local pgTAP: 36 assertions. Concurrent demotion of two local admin profiles left one administrator. Staging and production databases were not changed. | Apply the reviewed migration to staging, then production, only with the required credentials and a pre-apply dump |
| 2026-12-29 | Gate C — Fail-closed file inspection foundation | Implemented — unverified | PR [#187](https://github.com/eltonarunga/jinox-v1.0/pull/187), merged as `d7fbb0fe50e1481a8512ea7c7ec74d512e302ce3` | Unit tests only; no staging identities or storage objects | Signature inspection rejects incomplete PNG/TIFF signatures and unrecognized content. `inspectionPipelineReady()` remains false. Malware scanning, quarantine storage, and DICOM de-identification are not implemented. | Keep clinical uploads disabled; add quarantine storage and scanner worker before any real-file intake |
| 2026-12-29 | Gate C — Revocable private asset preview | Implemented — unverified on staging | PR [#188](https://github.com/eltonarunga/jinox-v1.0/pull/188), merged as `4f79f25b6ae57a5f016944e9ec80580db780db12` | Source, unit tests, and CI only | Application screens no longer mint five-minute signed URLs. Previews go through `/api/research/assets/[assetId]/content`, which re-checks the cookie session on every request. Staging post-revocation denial is not run. | Revoke client Storage SELECT so signed URLs cannot be minted; then verify preview denial after membership removal on staging |
| 2026-12-29 | Gate C — Client Storage SELECT revocation | Implemented — unverified on staging | PR [#189](https://github.com/eltonarunga/jinox-v1.0/pull/189), merged as `9cdb2b2bedac8766b94aa64964d15cadb54ac830` | Local replay, 37 pgTAP assertions, and GitHub Actions CI; Vercel preview blocked by Hobby daily deploy limit | Authenticated Storage SELECT policies on `jinox-clinical-assets` are removed. Preview download uses a server-only service-role key after JWT and RLS authorization. Staging denial tests are not run. Remote migrations were not applied. | Apply reviewed migrations only after staging/prod credentials are confirmed; then run strict staging signed-URL and preview-denial tests |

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