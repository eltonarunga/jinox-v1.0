# Workflows and Modules

## Core operating lifecycle

### 1. Customer and project onboarding

The target workflow defines project scope, intended use, data ownership, permitted purposes, roles, deliverables, quality criteria, retention, and governance requirements before sensitive data is accepted.

Project metadata and membership foundations exist. Full customer onboarding and commercial project operations remain incomplete.

### 2. Collection and intake

The target workflow supports approved structured capture, secure uploads/imports, source provenance, modality metadata, validation, and remediation.

Current code contains case, asset, and structured intake foundations. Production-grade file inspection, malware scanning, robust de-identification, and safe handling of sensitive medical files are not complete. Use synthetic data only.

### 3. Dataset curation

The target workflow normalizes metadata, detects duplicates and missing information, applies inclusion/exclusion criteria, and preserves curator decisions and source lineage.

Dataset metadata/items and curation-related foundations exist. A complete operational curation and remediation workbench remains to be delivered.

### 4. Annotation

The target workflow defines label schemas, task templates, guidelines, assignable work units, qualified annotators, and immutable submission history.

Annotation records and revision foundations exist. Workforce-scale assignment and task orchestration are incomplete.

### 5. Independent QA and adjudication

The target workflow includes independent review, sampling, reference items where appropriate, disagreement handling, adjudication, and defined agreement metrics.

Some review and access foundations exist. Complete independent QA operations, reviewer assignment, adjudication, and quality analytics remain incomplete.

### 6. Dataset release and delivery

The target workflow requires governance approval, quality gates, immutable versioning, reproducible manifests, checksums, controlled export, and delivery records.

The code includes immutable metadata eligibility manifests and checksums. This is not equivalent to complete reproducible file/label packaging, release approval, or customer delivery.

### 7. Model development and evaluation

The target workflow uses approved dataset versions, documented splits, leakage controls, reproducible experiments, evaluation, and model artifact governance.

The current training workspace is preparation-only. There is no complete training execution engine, model registry, or validated serving pipeline connected.

## Current application workspaces

The route list below describes the current application surface, not proof that each page implements the full target workflow.

| Route | Workspace purpose and boundary |
| --- | --- |
| `/projects` | Project directory and project workspace foundations |
| `/data` | Data intake and collection foundations |
| `/datasets` | Dataset catalogue and dataset detail |
| `/annotate` | Annotation workspace |
| `/quality` | Review and QA workspace foundations |
| `/clinical` | Clinical record workflow surface |
| `/diagnostics` | Human-entered clinical assessments; not AI diagnosis |
| `/environment` | Environmental measurements and data entry |
| `/genetics` | Research protocol/planning surface; not individual genetic prediction |
| `/twin` | Pseudonymous case-record viewer; not a validated digital-twin simulator |
| `/training` | Model-development preparation; does not execute training jobs |
| `/profile` | User profile |
| `/admin` | Administration and governance workspace |

## Workflow principles

- Human accountability must remain explicit for consequential data and annotation decisions.
- Every quality metric needs a definition, cohort, and denominator.
- Throughput is not a substitute for quality.
- A status label is not proof that a workflow stage has been completed.
- Dataset release and training use require project-specific rights and governance checks.
- Clinical AI claims require separate evidence and validation.

See [the operating model](../product/operating-model.md) for roles, lifecycle details, and target operating procedures.
