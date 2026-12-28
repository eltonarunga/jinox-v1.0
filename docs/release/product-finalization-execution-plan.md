# JinoX AI — Product finalization execution plan

**Status:** Active execution plan; no production-data authorization is implied  
**Last reviewed:** 2026-12-28  
**Scope:** Close security, workflow, and operational gaps in the existing Next.js + Supabase modular monolith.

## 1. Product-finalization rule

JinoX is finalized only when the implemented workflow matches the public product description and the release gates are evidenced in a dedicated staging environment. Feature presence, source review, ordinary CI, a Vercel Preview deployment, or a successful synthetic smoke test is not equivalent to operational readiness.

Until Gate A–F evidence is complete, keep the product restricted to synthetic data. Do not upload real patient records, radiographs, CBCT, intraoral scans, genomic data, or identifiable health information.

This plan supplements, but does not replace, [the canonical multi-user MVP readiness checklist](../release/multi-user-mvp-readiness.md), [the product roadmap](../../planning.md), and [the backlog](../../tasks.md).

### Rechecked implementation baseline

The repository remains an **early-stage prototype, not a finalized product**. Its README prohibits real-patient-data uploads because file inspection, malware scanning, and robust de-identification are incomplete. The following distinctions govern this plan:

- **Collection and file safety:** case/asset intake foundations exist, but production-grade inspection, malware scanning, quarantine promotion, robust de-identification, and operational exception handling are not complete. This remains P0.
- **Annotation and QA:** queued-item assignment, annotation drafting/saving/submission, revision history, and an independent review-decision foundation exist in source. This is partial workflow implementation, not a complete annotation/QA service. Reviewer assignment/capacity, sampling, disagreement handling, adjudication, gold/reference sets, and quality analytics remain incomplete.
- **Workforce operations:** the complete workforce-management module is not implemented. Qualification, workload, eligibility, and operational capacity controls remain backlog work.
- **Audit trail:** audit coverage is a tracked prerequisite and selected event foundations exist. End-to-end coverage, append-only integrity, effective database write privileges, atomicity across critical operations, and staging verification remain unverified. JX-013 is in progress, not “absent” and not complete.
- **Dataset release and delivery:** PR #69 documents the controlled-export architecture and required gates; documentation is not implementation. A hashed metadata eligibility manifest exists in source, but reproducible file/label packaging, customer-scoped delivery, and withdrawal-aware access remain incomplete. JX-015 is partial; JX-016 is architected but blocked.
- **Staging:** strict authorization tests are manually dispatched (PR #89) and require a provisioned isolated environment, staging-only secrets, reconciled schema, and synthetic fixtures. PR #66 documents fixture requirements, while PR #91 records migration conflicts requiring baseline reconciliation. Until those prerequisites are satisfied, integration verification is a hard blocker; green ordinary CI or skipped tests do not satisfy it.
- **Security hardening:** merged dependency, authorization, and CI patches improve individual controls, but do not establish a reconciled security architecture or production assurance. Examples include PR #57 removing the service-role public-screening write path, PRs #62–#63 patching vulnerable tooling dependencies, and PR #84 adding a regression test against direct dataset-item workflow-status changes. These are bounded fixes, not proof that all authorization paths or deployment environments are secure. Environment isolation, migration replay, effective grants/RLS, storage lifecycle, and end-to-end authorization still require evidence.

The P0 priorities remain environment isolation, database/schema reconciliation, quarantine-first safe intake and de-identification, and audit integrity. No product-finalization or production-readiness claim is permitted until these and the remaining release gates are verified.

## 2. Sequencing and release gates

| Phase | Priority | Outcome | Depends on |
|---|---|---|---|
| P0-A: environment and identity boundary | Critical | Preview, staging, and production are isolated; authentication, authorization, and step-up controls are verified | Sanitized staging baseline and deployment configuration |
| P0-B: migration and authorization reconciliation | Critical | Applied schema/history, grants, RLS, and application RPC contracts are reconciled | Dedicated disposable staging environment |
| P0-C: safe asset intake | Critical | Private quarantine, server-side inspection, scanning, de-identification, and controlled promotion | P0-A and P0-B |
| P0-D: audit and incident evidence | Critical | Tracked audit foundations are completed into attributable, append-only, privacy-safe, atomic event coverage with operational monitoring | P0-B |
| P1-A: collection and curation | High | Validated, traceable assets and records can be curated with explicit eligibility | P0-A through P0-D |
| P1-B: workforce and annotation | High | Authorized tasks can be assigned, completed, independently reviewed, and adjudicated | P0-A, P0-B, P0-C, P0-D, P1-A |
| P1-C: quality and dataset delivery | High | Reproducible, permissioned, governed packages can be approved and delivered | P1-A and P1-B |
| P2: model development operations | Later | Approved dataset versions can feed reproducible training/evaluation workflows | P1-C |
| P3: advanced research | Gated | Foundation models, simulation, genomics, climate-health, and clinical research proceed only with separate evidence and approvals | Appropriate data, partners, funding, ethics, and independent validation |

No later phase can waive an earlier security or governance gate.

## 3. P0-A — Environment, identity, and session controls

### Required work
- Establish independent Supabase projects/environments for staging and production; verify Vercel Preview and Production environment-variable scopes rather than assuming them.
- Prevent Preview builds from using production database credentials. Use separate credentials and synthetic fixtures for staging.
- Verify authentication lifecycle, role matrix, project membership, cross-user isolation, revocation behavior, and privileged server-side actions.
- Add MFA enrollment and step-up requirements for sensitive operations where supported by the chosen Supabase Auth configuration. Enforce assurance level in server/database authorization for sensitive tables and operations, not only in the UI.
- Keep service-role credentials server-only. Confirm no secret is present in a client bundle, public environment variable, log, or test artifact.
- Document local logout versus global session revocation accurately.

### Exit evidence
- Environment-variable inventory with public/server classification and environment scope.
- Staging tests for non-MFA and MFA sessions on protected actions, plus all supported project roles.
- Cross-user and cross-project deny tests.
- Verified Preview deployment cannot mutate or read production data.

## 4. P0-B — Database baseline and application contract

### Required work
- Reconcile the live applied migration history to repository migration files by content, not by guessed timestamp or filename alone.
- Recover and review the exact historical baseline for unmatched applied migrations.
- Reconcile schema, function signatures, table/column definitions, grants/default privileges, RLS policies, Storage policies, and triggers in a sanitized staging export.
- Map every current application RPC and column dependency to the reconciled staging schema.
- Resolve owner immutability, audit-write integrity, Storage object mutation, public/anonymous legacy routes, consent lifecycle, and default-privilege risks with forward-only reviewed changes.
- Rebuild a disposable staging database from the approved baseline and prove ordered migration replay before proposing production deployment.

### Staging progress — 2026-12-28

Two forward-only migrations were applied to the dedicated staging project to tighten defaults for objects created by the `postgres` role. The first removes default table/sequence grants and schema-specific function grants to `anon` and `authenticated` in `public`; the second removes the global default `PUBLIC EXECUTE` grant for future functions created by `postgres`. A disposable table/sequence/function probe passed and its objects were removed. The reproducible SQL is in [the staging default-privilege probe](../testing/staging-default-privilege-probe-2026-12-28.sql). The main project was not modified. This is a limited privilege-hardening step only: the staging application schema is still empty, the legacy baseline dependency remains unresolved, and strict multi-role authorization verification is not complete.

### Exit evidence
- Reviewed schema and migration-history snapshot with secrets and personal data excluded.
- Application-to-database compatibility matrix with each route, RPC, table, and required column.
- Clean replay result on disposable staging.
- Positive and negative authorization tests using distinct synthetic identities.
- No remote migration or policy change without explicit approval and a separately reviewed deployment step.

## 5. P0-C — Safe file intake and de-identification

### Required architecture

**Browser → private quarantine → server-side inspection → malware scan → format-specific validation/de-identification → human or automated release decision → approved private storage**

Quarantine is private and inaccessible to ordinary project users. Unscanned, malformed, failed, or unreviewed files must never receive ordinary asset-preview or dataset-release URLs.

### Required work
- Enforce upload size, allowed format, content signature, and object ownership server-side. Browser MIME/extension checks are advisory only.
- Use a malware-scanning adapter with an isolated scanner worker and explicit timeout, retry, failure, and outage behavior. A scan failure must fail closed.
- Treat generic Content Disarm and Reconstruction as format-specific, not universal. Office/PDF formats may need CDR; DICOM, radiographs, CBCT, and intraoral imagery require modality-aware parsing and transformations that preserve clinically relevant pixel data and metadata integrity.
- Inspect archives safely: block traversal, decompression bombs, nested archive abuse, unsupported formats, and resource exhaustion.
- Validate DICOM structure, required tags, transfer syntax, dimensions, and modality consistency using tested libraries and bounded resource budgets.
- De-identify DICOM metadata using a documented profile and controlled date/UID handling. Detect possible burned-in identifiers using OCR and human review; do not assume metadata scrubbing removes pixel-level identifiers.
- Apply structured-text PII detection and minimization. Avoid sending sensitive content to external scanning/OCR providers unless contract, residency, retention, and permitted-use requirements are approved.
- Store scan/de-identification outcomes as minimal structured evidence: engine/version, policy version, timestamp, result, and opaque asset reference. Do not put patient content, raw identifiers, or scanner payloads in audit logs.
- Promote only successfully inspected and approved objects to the approved private namespace. Keep cleanup, retention, and reprocessing behavior explicit.

### Exit evidence
- Threat-model and format-support matrix.
- Synthetic malicious, malformed, oversized, archive, DICOM, and burned-in-text fixtures.
- Tests proving quarantine isolation, fail-closed behavior, no signed URL before approval, safe retry, and cleanup.
- De-identification validation by qualified reviewers on representative synthetic/test fixtures.
- No real-patient-data intake until legal/ethics, privacy, technical, and operational approval is separately documented.

## 6. P0-D — Audit integrity, monitoring, and response

### Current status
Audit/event foundations are present for selected operations and audit coverage is a tracked prerequisite (JX-013, including the coverage work recorded in PR #71). This is not evidence of complete or tamper-resistant coverage. Effective grants, RLS, trigger/RPC writers, atomicity, event completeness, and staging assertions remain unverified.

### Required work
- Inventory critical mutations and define the minimum event contract for project, dataset, consent, asset, assignment, annotation, review, release, export, permission, and administrative events.
- Generate security-critical evidence at the database boundary for mutations that must not be bypassable by the application. Use narrowly scoped trigger/RPC writers with fixed event mappings, actor derivation, safe metadata allowlists, and restricted execution grants.
- Preserve append-only semantics for audit events. Do not store unrestricted before/after JSON for clinical or patient-bearing rows; use field allowlists, redaction, and resource identifiers instead.
- Prove that a failed audit write rolls back the protected mutation where atomic evidence is required.
- Decide retention and immutable off-site archival only after data residency, encryption, key ownership, cost, legal hold, and deletion obligations are reviewed. Object Lock is an option, not an assumed requirement.
- Add error tracking and alerting for scan/de-identification failures, authorization denials, unexpected export attempts, failed background jobs, and database/storage health.
- Define backup, restore, incident response, credential rotation, access revocation, and breach escalation runbooks.

### Exit evidence
- Threat model and event inventory.
- Trigger/RPC security review and staging tests for actor integrity, exactly-once behavior, rollback, and direct-write denial.
- Redaction tests showing no sensitive clinical content or secrets in logs.
- Alert routing and restore exercise evidence.

## 7. P1-A — Collection and curation

- Define versioned collection templates by supported modality and research task. Collect only fields necessary for the declared purpose.
- Keep diagnosis/impression fields clearly identified as clinician-entered where applicable; do not imply automated inference.
- Validate file integrity and modality against declared metadata after quarantine processing.
- Build curation queues for missing fields, duplicates, invalid metadata, uncertain provenance, consent/use restrictions, and quality exceptions.
- Preserve source provenance and correction history.
- Make withdrawal and data-use restrictions propagate to dataset eligibility and future releases.

**Exit evidence:** synthetic end-to-end collection and curation tests, completeness reports with explicit denominators, traceable corrections, and release-blocking eligibility rules.

## 8. P1-B — Workforce, annotation, and independent QA

### Current status
Basic queued-item assignment, draft/save/submit, revision-aware editing, and independent review-decision foundations exist in source. The complete workforce-management module is not implemented, and the independent QA operating model remains incomplete.

**Dependency boundary:** P1-B implementation may use synthetic fixtures while P0-C and P1-A are incomplete. It must not accept real or production-intended assets, or move assets into annotation, until private quarantine/inspection/de-identification controls (P0-C) and collection/curation eligibility (P1-A) have passed their exit evidence. The phase-table dependencies are release prerequisites, not permission to bypass them for a live workflow.

- Define permissioned roles and capabilities for project manager, annotator, reviewer, senior adjudicator, compliance/data steward, and administrator. Do not add role labels until each role has an explicit permission matrix and test cases.
- Implement task creation, eligibility checks, assignment, reassignment, workload views, and revocation behavior.
- Use an explicit state machine with role-bound transitions; retain revision and reviewer provenance.
- Support changes-requested workflows without overwriting the prior annotation or reviewer evidence.
- Add guideline and schema versioning, qualification evidence, and modality-specific acceptance rules.
- Add configurable consistency checks and a QC-failure queue.
- Measure inter-annotator agreement only where the task and sample support it. Cohen's kappa is appropriate for two-rater categorical cases; Fleiss' kappa for multiple raters under its assumptions; weighted kappa for ordered categories. Define sampling, missingness, prevalence effects, confidence intervals, and interpretation before using thresholds.
- Route disagreements to qualified adjudicators. Do not auto-accept or auto-reject labels solely from a generic agreement threshold.

**Exit evidence:** role/state transition tests, revision lineage, self-review denial, task assignment isolation, adjudication fixtures, and metric tests with known synthetic examples.

## 9. P1-C — Dataset package and delivery

### Current status
The controlled-export architecture is documented (PR #69), and a hashed metadata eligibility manifest exists in source. This does not constitute a reproducible export package or customer-delivery implementation. File/label packaging, exact release membership, byte-integrity verification, quality/provenance bundle, permissioned delivery, and withdrawal-aware access remain incomplete.

- Bind each release to immutable dataset membership, exact annotation revisions, source-byte checksums, schema/guideline versions, provenance, de-identification state, and QA evidence.
- Produce a manifest and reproducible package; include a clear statement of exclusions, limitations, and permitted use.
- Implement export formats only for validated task types (for example, CSV/JSON for structured records and COCO for supported vision labels). DICOM-SEG requires a separate validated imaging workflow; do not claim it from generic mask export.
- Require independent governance approval for restricted exports.
- Enforce server-side recipient/project scope, expiry, revocation model, and audit events.
- Make consent withdrawal and other use restrictions block future releases and trigger a governed review of existing releases.

**Exit evidence:** deterministic package rebuild, manifest/checksum verification, authorization/expiry tests, approval audit trail, and withdrawal regression tests.

## 10. P2 — Model development and advanced research

Model training, registry, inference, digital twins, genomics, climate-health analytics, and clinical decision support remain downstream research capabilities. They require approved datasets, independent scientific protocols, external validation where appropriate, subgroup analysis, safety/human-factors review, and regulatory assessment. Synthetic MedGemma smoke tests and provider configuration are not model validation.

## 11. Definition of product finalized

JinoX may be described as a controlled multi-user data-operations MVP only when:
1. Gates A and B are verified against a dedicated staging baseline.
2. Gate C proves quarantine, scanning, validation, de-identification, and private asset lifecycle.
3. Gate D proves the documented end-to-end synthetic workflow and accurate capability boundaries.
4. Gate E proves operational monitoring, backup/restore, CI, environment isolation, and incident procedures.
5. Gate F records controlled-release approval and accurate privacy/onboarding materials.
6. No unresolved critical/high security issue or known blocker is silently waived.
7. Real-data enablement remains a separate project-specific approval, not an automatic consequence of MVP release.

## 12. Immediate execution order

1. Complete post-merge verification of Docker/CI changes.
2. Reconcile the database baseline and app/database compatibility without touching production.
3. Implement and test the owner-immutability and audit-integrity controls only after staging schema/grants are reconciled.
4. Establish staging fixtures and execute the strict authorization workflow.
5. Design the quarantine/scanning/de-identification adapter contract and test it with synthetic fixtures.
6. Implement workforce state transitions and QC on the reconciled schema.
7. Implement release packaging and withdrawal-aware eligibility.
8. Complete observability, recovery, documentation, and controlled release review.

