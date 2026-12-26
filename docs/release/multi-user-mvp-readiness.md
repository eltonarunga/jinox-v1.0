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
- [ ] Clean dependency install succeeds from the lockfile.
- [ ] Unit tests pass.
- [ ] Type checking passes.
- [ ] Lint passes (known non-blocking warnings are documented).
- [ ] Production build passes.
- [ ] Dependency/security audit passes with critical/high findings failing CI.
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

## 5. Evidence register

Update this table whenever a checklist item changes status.

| Date | Gate / item | Status | Commit / PR | Environment and test identities | Evidence / result | Follow-up |
|---|---|---|---|---|---|---|
| 2026-12-26 | Initial baseline recorded | In progress | main at recorded baseline | Source/history review only | Staging schema, RLS and multi-user tests not verified | Begin Gate A and obtain sanitized staging evidence |

## 6. Session handoff protocol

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

## 7. Scope and change controls

- Preserve existing backend behaviour and database state unless the user explicitly authorizes a scoped change.
- Do not inspect or mutate production data as a substitute for staging tests.
- Do not apply remote Supabase migrations, alter RLS, or change storage policies without an approved migration and explicit authorization.
- Use synthetic fixtures and dedicated staging identities.
- Do not claim staging or production verification based on unit tests or source inspection.
- Keep PRs focused, preserve newer main-branch work, and require CI plus relevant staging evidence before merge.
- Treat clinical AI, real patient-data ingestion, training execution, and model serving as separately governed post-MVP capabilities.
