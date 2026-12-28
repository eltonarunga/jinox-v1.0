# JinoX AI — Product and engineering backlog

**Status:** Active backlog  
**Last reviewed:** 2026-12-28  
**Prioritization:** P0 = security/release blocker; P1 = core data operations; P2 = model development and scale; P3 = gated research expansion

This backlog is organized around JinoX's AI data operations business: collect, curate, annotate, quality-check, deliver datasets, then support model training and evaluation. See [the product operating model](docs/product/operating-model.md), [roadmap](planning.md), and the [product finalization execution plan](docs/release/product-finalization-execution-plan.md).

## Working agreements

> **MVP release control:** Use [docs/release/multi-user-mvp-readiness.md](docs/release/multi-user-mvp-readiness.md) as the canonical multi-user release checklist and evidence register. Coding agents must map work to its gates and must not mark items verified without passing evidence.


- Do not ingest real patient data until legal basis, ethics/consent, privacy, storage, access, and incident controls are verified for the project.
- Use synthetic data and dedicated staging accounts for tests.
- A task is complete only when acceptance criteria and verification evidence are satisfied.
- A skipped integration suite is not successful authorization verification.
- Keep customer data, contributor identity/payments, and annotation judgments appropriately separated.
- Keep changes small, reviewable, and documented.

## P0 — Security and platform foundation

### JX-001 — Dependency security remediation
**Status:** Complete for the current lockfile and audit policy · **Milestone:** M1  
The dependency baseline remains reproducible through `npm ci`. PR #124 patched the critical `cross-spawn` and moderate `semver` transitive advisories without changing application dependency ranges. The post-merge npm audit reports zero critical, high, moderate, or low findings. PR #125 made the audit run on pull requests and fail closed when critical or high findings are present.

The 2026-12-24 audit is a snapshot, not a guarantee of future safety or proof that every dependency is non-exploitable. Keep the scheduled audit enabled and review new findings through compatible, tested upgrades. Do not merge isolated major upgrades to ESLint, Next.js, or Tailwind CSS: Dependabot PRs #120, #130, #131, and #132 failed compatibility/build checks and were closed with the reasons recorded in their discussions. A future toolchain migration must coordinate peer dependencies, CLI/configuration changes, CSS migration, and runtime validation.

**Acceptance:** Current audit reports zero findings; PRs are audited; critical/high findings fail the audit job; clean install, tests, type check, lint, and build pass; no blind force-upgrade.

### JX-002 — Environment configuration and startup validation
**Status:** In progress / verify after PR #42 · **Milestone:** M1  
Reconcile environment template, Supabase clients, middleware, and startup behavior.

**Acceptance:** Every variable has purpose and exposure classification; browser and server secrets are separated; configuration errors are actionable; no secrets committed.

### JX-003 — Reproducible dependency installation
**Status:** Complete · **Milestone:** M1  
CI installs from the committed lockfile using `npm ci`. The lockfile was regenerated through npm in GitHub Actions and committed with the dependency updates.

**Verification:** PRs #58, #62–#64, and #124–#128 passed the applicable CI checks. The strict staging workflow is manual and has not been run in this refactor; ordinary CI may skip remote authorization assertions when staging fixtures are unavailable.

**Acceptance:** Clean install succeeds from lockfile; CI and contributor Node/npm versions align; dependency changes update lockfile in the same PR.

### JX-004 — Staging authentication, RLS, and storage verification
**Status:** In progress — source-level hardening merged; remote staging verification pending · **Milestone:** M1  
PR #127 removed the research-workspace migration's dependency on the deprecated schema helper and replaced the stale prototype `schema.sql` with a do-not-apply notice. PR #128 removed permissive legacy membership RLS policies that had remained OR-combined with later owner-only policies, and added a principal-investigator regression test. The strict staging workflow now requires the annotation workflow fixtures and PI identity. A subsequent source audit found that migrations 3–4 still reference legacy `counties`, `model_versions`, and `dataset_snapshots` tables with no current versioned creation path; clean replay is therefore held pending a reviewed baseline decision. See [the migration inventory and baseline reconciliation](docs/database/migration-inventory-and-baseline-reconciliation.md) and the [field-level legacy baseline proposal](docs/database/legacy-public-health-baseline-proposal.md). The proposal distinguishes current API read dependencies from the unused model-metrics compatibility table and conditions anon read on explicit data-owner approval. The three public aggregate-read routes now fail closed with HTTP 503 unless the server-side `JINOX_PUBLIC_AGGREGATE_READS_ENABLED=true` flag is deliberately set; the environment template defaults it to false. This does not replace RLS or grant review. The 2026-12-27 [Storage access and asset-integrity source audit](docs/testing/storage-access-source-audit.md) identifies tracked owner UPDATE/DELETE policies on Storage objects that are not removed by the later asset-intake hardening; effective deployed policies remain unverified. PR #181 adds strict-staging regression tests for registered-object overwrite/delete denial, unrelated-user denial, and orphan cleanup. These tests are wired into the manual workflow but have not been run; they are expected to expose the current source-level policy gap until the forward-only Storage policy migration is applied.

On 2026-12-28, the dedicated staging project received two narrowly scoped, forward-only default-privilege migrations for objects created by the `postgres` role. A disposable probe created and removed a table, sequence, and function, confirming that `anon` and `authenticated` do not receive default access to those new `public` objects and that new functions do not inherit `PUBLIC EXECUTE`. The reproducible SQL is checked in at [the staging default-privilege probe](docs/testing/staging-default-privilege-probe-2026-12-28.sql). The main `jinox-ai` project was not modified. No application tables, data, RLS policies, or Storage objects were changed. This is a limited staging hardening result, not completion of JX-004.

Do not apply application-schema migrations or change Storage/RLS on a remote project until the baseline, migration history, and Storage grants/policies are reconciled. The staging project still has no JinoX application schema, and strict multi-role authorization tests have not been demonstrated as executed.

**Acceptance:** Cross-user/project access is denied; role scenarios are verified; signed URL expiry and storage paths are tested; applied migration inventory is recorded.

### JX-005 — Secure collection and file intake
**Status:** Pending · **Milestone:** M1  
Implement a private quarantine-first intake pipeline: server-side file signature/content inspection, malware scanning, safe archive handling, modality-aware DICOM/medical-image validation, metadata and burned-in-text de-identification, and controlled promotion to approved private storage. Generic CDR must not be applied blindly to DICOM or imaging formats. The 2026-12-27 [Storage access and asset-integrity source audit](docs/testing/storage-access-source-audit.md) also records the need to remove post-upload object overwrite and registered-object deletion paths while preserving cleanup of unregistered orphan uploads. No fix is merged or staging-verified.

**Acceptance:** Uninspected objects remain isolated in private quarantine; scan/inspection failures fail closed; no ordinary signed URL or dataset eligibility exists before approval; malformed, oversized, and malicious files are rejected; de-identification is validated with representative test fixtures; real-data limitations are explicit.

### JX-006 — Collection provenance and intake remediation
**Status:** Pending · **Milestone:** M1  
Standardize source, modality, collection method, rights, consent/legal basis, timestamps, and provenance; add actionable intake errors and curator remediation.

**Acceptance:** Every accepted asset has required provenance; corrections preserve history; missing or invalid metadata is visible; no silent data loss.

### JX-007 — Backup, restore, monitoring, and incident response
**Status:** Pending · **Milestone:** M1  
Define and test recovery, monitoring, access revocation, incident ownership, and retention.

**Acceptance:** Recovery objectives agreed; staging restore recorded; escalation owners identified; procedures cover unauthorized access, disclosure, credential exposure, and withdrawal.

### JX-025 — Environment isolation and deployment configuration
**Status:** Pending · **Milestone:** M1  
Prove that local, Preview, staging, and production environments use the intended isolated credentials and data boundaries. Preview must not read or mutate production Supabase data. Document variable scope, deployment promotion, and rollback.

**Acceptance:** Environment inventory is reviewed; Preview-to-production access is denied; staging uses synthetic fixtures; production credentials are scoped only to production deployments; no secret is exposed to client bundles.

### JX-026 — MFA assurance and sensitive-operation step-up
**Status:** Pending · **Milestone:** M1  
Evaluate Supabase Auth MFA support and enforce appropriate assurance levels for sensitive patient-data, annotation, export, and administrative operations at the authorization boundary. UI prompts alone are insufficient.

**Acceptance:** Supported MFA enrollment and recovery flows are documented; staging tests prove non-step-up sessions are denied on protected operations and authorized MFA sessions can proceed; service-role credentials remain server-only.

## P1 — Dataset curation and annotation operations

### JX-008 — Dataset curation workbench
**Status:** Pending · **Milestone:** M2  
Build item inventory, inclusion/exclusion rules, duplicate detection, missing-data checks, validation status, and curator remediation queues.

**Acceptance:** Curators can filter and resolve issues; source data remains traceable; changes are audited; quality flags have defined meanings.

### JX-009 — Annotation task templates and guideline versioning
**Status:** Pending · **Milestone:** M2  
Define task types, label schemas, rubrics, guideline versions, examples, uncertainty rules, and modality-specific input requirements.

**Acceptance:** Every annotation references exact schema/guideline versions; changes do not silently reinterpret historical labels; task definitions are testable and documented.

### JX-010 — Annotation assignment and workload operations
**Status:** In progress — basic queued-item assignment UI implemented; workforce and database hardening remain · **Milestone:** M2  
The current annotation page lets owners/PIs assign or unassign queued items to project researchers. It updates only `assigned_to` and disables the control after work begins. The tracked database migration still grants direct status updates to authenticated users, and workload views, eligibility/qualification operations, audited active-item reassignment, and staging verification remain incomplete.

**Acceptance:** Only eligible users receive tasks; annotators see assigned work only; assignment changes are audited; revoked members lose access.

### JX-011 — Annotation workspace and revision history
**Status:** In progress — basic structured annotation and revision workflow implemented; broader modality and acceptance work remains · **Milestone:** M2  
The current workspace supports structured labels/notes, draft save, submission, and revision-aware editing through the database workflow. Modality-specific tools, versioned task guidelines, keyboard/accessibility acceptance, and staging verification remain incomplete.

**Acceptance:** User input is preserved safely; submissions retain actor and timestamp; revisions are traceable; permission boundaries are tested.

### JX-012 — Independent QA, review, and adjudication
**Status:** In progress — independent review foundation implemented; full QA operations remain incomplete · **Milestone:** M3  
The current source includes a reviewer queue and an independent accept/changes-requested/reject operation with reviewer authorization, self-review denial, review history, and item-state transition. Sampling, disagreement management, adjudication, gold/reference sets, agreement metrics (including task-appropriate Cohen/Fleiss/weighted kappa), QC rules, quality reporting, and staging verification remain incomplete. Metrics must define their sample, assumptions, missingness, and interpretation; generic thresholds must not automatically decide annotation acceptance.

**Acceptance:** Self-review is blocked in UI and database; reviewer rationale is captured; disagreement history is retained; agreement metrics define method, denominator, and sample.

### JX-013 — Operational audit coverage
**Status:** In progress — tracked prerequisite and partial event foundations; end-to-end coverage and integrity unverified · **Milestone:** M2–M3  
Audit coverage is an explicit prerequisite for controlled dataset export (including the work tracked in PR #71). Current source contains selected event foundations, but this does not establish complete or tamper-resistant operational coverage. Reconcile effective grants/RLS and verify atomic, exactly-once writes for critical project, dataset, consent, asset, assignment, annotation, review, release, and export operations in disposable staging. Keep patient content and secrets out of event metadata.

**Acceptance:** Required audit writes are atomic with critical resource changes; tests prove rollback; logs exclude patient content and secrets.

## P1 — Dataset quality, packaging, and customer delivery

### JX-014 — Dataset readiness and quality framework
**Status:** Pending · **Milestone:** M3  
Define modality/task-specific completeness, duplicates, label distribution, missingness, representativeness, provenance coverage, and QA checks.

**Acceptance:** Metrics have definitions and denominators; unverified values remain visible; reports include limitations and coverage gaps.

### JX-015 — Versioned dataset release and manifest
**Status:** In progress — immutable eligibility manifest implemented; export-grade release controls remain pending · **Milestone:** M3  
The current release RPC creates a hashed, append-only eligibility manifest. It does not yet pin a relational release-membership record for exact annotation revisions, verify source bytes against stored checksums, or include the full quality/provenance approval package. See [dataset export and controlled delivery architecture](docs/architecture/dataset-export-delivery.md) (PR #69) for the proposed design.

**Acceptance:** Release blocked when governance or quality gates fail; artifacts are reproducible; every release is traceable and audited.

### JX-016 — Permissioned dataset delivery and export
**Status:** Pending — architecture documented; implementation blocked on JX-004, JX-005, JX-006, JX-013 and JX-017 · **Milestone:** M3  
Implement customer/partner-scoped exports, delivery formats, access expiry, audit, and withdrawal/retention handling. Do not expose files until byte-level integrity, malware/content validation, de-identification, permitted-use checks and staging authorization are verified.

**Acceptance:** Server-side authorization; scope matches permitted use; delivery events are auditable; revoked/expired access is denied.

### JX-017 — Privacy, ethics, and data-use governance
**Status:** Pending · **Milestone:** M1–M3  
Operationalize project-specific ethics determination, consent/waiver, lawful basis, data-sharing terms, retention, deletion, withdrawal, and cross-border transfer controls.

**Acceptance:** Named data steward and approval process per real-data project; qualified local review; source and downstream obligations documented; product copy matches actual controls.

## P2 — Model development and operational scale

### JX-018 — Reproducible dataset splits and leakage controls
**Status:** In progress — Stage 0 deterministic synthetic split generation and validation implemented; governed-release integration and real-data identity controls remain pending · **Milestone:** M4  
Create versioned training/validation/test split workflows appropriate to the task, including patient-level separation where required. The current generator uses a seeded, subject-grouped assignment and canonical split checksum; the validator checks exact release lineage, partition coverage, duplicate assignment, and subject-level separation. It does not prove real-world identity grouping or create governed release records.

**Acceptance:** Split logic is documented and deterministic; leakage checks are tested; split artifacts are tied to immutable dataset versions.

### JX-019 — Model training orchestration and experiment tracking
**Status:** Future / gated · **Milestone:** M4  
Add training execution only after governed dataset releases exist; track code, configuration, compute environment, dataset version, model version, and run metadata.

**Acceptance:** Experiments can be reproduced; compute access and artifacts are permissioned; failures and resource use are recorded; no clinical readiness is implied.

### JX-020 — Model evaluation and registry
**Status:** Design proposal documented; schema implementation blocked on migration-baseline reconciliation, participant-linkage verification, role approval and disposable staging replay · **Milestone:** M4  
Add benchmark evaluation, subgroup analysis, model artifact registry, versioning, and controlled access. The proposed protocol/split/run schema and RLS boundary are documented in [evaluation registry schema and RLS proposal](docs/database/evaluation-registry-schema-and-rls-proposal.md). No SQL migration or remote database operation is authorized by that proposal.

**Acceptance:** Evaluation protocol and cohorts are explicit; metrics include uncertainty and limitations; outputs are traceable; deployment remains separately gated.

### JX-021 — Workforce qualification and operations
**Status:** Pending — core workflow gap · **Milestone:** M2–M5  
Implement the minimum project-scoped task operations required for the data-operations lifecycle: qualification/eligibility, assignment and reassignment, workload visibility, role-bound state transitions, reviewer capacity, and adjudication. Defer compensation and broad contributor marketplace functions until demand and governance are validated.

**Acceptance:** Role qualification is verified; workload and quality are measured fairly; contributor identity/payment data is segregated from clinical records and labels; capacity assumptions are validated.

### JX-022 — Customer project and commercial operations
**Status:** Future / validate demand · **Milestone:** M5  
Explore scoped proposals, acceptance criteria, service reporting, usage measurement, contracts, billing integration, and customer support.

**Acceptance:** Commercial terms align with data rights and service capacity; pricing reflects complexity and QA; no unsupported service-level promises.

## P3 — Gated research extensions

### JX-023 — AI-assisted annotation
**Status:** Future / gated · **Milestone:** M6  
Explore model suggestions only after representative human-reviewed reference datasets and evaluation criteria exist.

**Acceptance:** Suggestions are clearly marked; human verification and provenance are preserved; held-out performance is measured; no autonomous clinical decision.

### JX-024 — Advanced scientific AI, genomics, and simulation
**Status:** Future / gated · **Milestone:** M6  
The proposal-aligned six-layer research vision is decomposed in [the Google.org AI for Science vision-to-capability roadmap](docs/strategy/google-org-ai-for-science-vision-roadmap.md). It covers the proposed multimodal dataset, foundation model, digital-twin simulation, genomic risk research, low-resource diagnostics, and climate-health intelligence, with current-state boundaries, staged prerequisites, and validation gates. This is a roadmap, not an implemented capability or commitment to deliver all six layers in 24 months.

**Acceptance:** Dedicated ethics, consent, access, and security review; independent scientific and safety evaluation; task-specific validation; regulatory assessment before clinical deployment. No proposal target is reported as achieved without independently reviewable evidence.

## Completed recently

- [x] Documented the proposed versioned evaluation registry, split-membership confidentiality, evaluation-custodian role, RLS/RPC controls, and migration gates. Source-only design; schema implementation remains blocked and no database was changed.
- [x] Added Stage 0 synthetic dataset-release and evaluation-run metadata validators plus deterministic subject-grouped split generation, canonical split checksums, and synthetic-only unit fixtures. This is an offline contract, not a persisted registry or model evaluation runner.
- [x] Consolidated primary navigation and simplified workflow pages — [PR #39](https://github.com/eltonarunga/jinox-v1.0/pull/39).
- [x] Cleaned annotation/environment page lint issues, corrected effect dependencies, and improved private asset preview handling — [PR #40](https://github.com/eltonarunga/jinox-v1.0/pull/40).
- [x] Hardened public Supabase URL validation, added unit tests, and corrected environment template guidance — [PR #42](https://github.com/eltonarunga/jinox-v1.0/pull/42).
- [x] Hardened GitHub Actions permissions/concurrency and moved CI to reproducible npm ci installs — [PRs #54–#58](https://github.com/eltonarunga/jinox-v1.0/pulls?q=is%3Apr+is%3Amerged).
- [x] Removed the generic service-role client from the public screening write path — [PR #57](https://github.com/eltonarunga/jinox-v1.0/pull/57).
- [x] Removed unverified seeded-data fallbacks and documented data-governance requirements — [PR #60](https://github.com/eltonarunga/jinox-v1.0/pull/60).
- [x] Added scheduled dependency auditing and retained machine-readable plus human-readable audit artifacts — [PR #61](https://github.com/eltonarunga/jinox-v1.0/pull/61).
- [x] Updated the TypeScript ESLint dependency chain — [PR #62](https://github.com/eltonarunga/jinox-v1.0/pull/62).
- [x] Patched PostCSS, postcss-selector-parser, and source-map-js dependencies without a Tailwind/Next.js major migration — [PR #63](https://github.com/eltonarunga/jinox-v1.0/pull/63).
- [x] Documented the controlled dataset export architecture, explicitly distinguishing metadata releases from actual export packages — [PR #69](https://github.com/eltonarunga/jinox-v1.0/pull/69).

- [x] Patched vulnerable transitive tooling dependencies and restored a zero-finding npm audit — [PR #124](https://github.com/eltonarunga/jinox-v1.0/pull/124).
- [x] Enforced pull-request dependency auditing with a critical/high severity gate — [PR #125](https://github.com/eltonarunga/jinox-v1.0/pull/125).
- [x] Made the research-workspace migration use the helper from its preceding migration, deprecated the stale prototype schema bootstrap, and documented the Supabase migration source of truth — [PR #127](https://github.com/eltonarunga/jinox-v1.0/pull/127).
- [x] Required annotation revision/reassignment/release fixtures in strict staging validation — [PR #126](https://github.com/eltonarunga/jinox-v1.0/pull/126).
- [x] Removed permissive legacy project-membership RLS policies and added principal-investigator membership-boundary regression coverage — [PR #128](https://github.com/eltonarunga/jinox-v1.0/pull/128).

## Backlog maintenance

Give every task a unique ID, milestone, status, testable acceptance criteria, and verification link. Move completed tasks to the completed section with evidence rather than deleting history.
