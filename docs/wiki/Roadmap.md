# Roadmap and Implementation Status

## Status summary

JinoX is an evolving AI data operations prototype. The primary product direction is governed collection, curation, annotation, independent QA, and dataset delivery for oral and craniofacial health data.

| Area | Current status |
| --- | --- |
| Project metadata and membership | Foundations exist; complete customer onboarding is incomplete |
| Data intake | Case, asset, and structured intake foundations exist; production-grade inspection and de-identification are incomplete |
| Dataset management | Metadata/items and curation foundations exist; complete curation operations remain incomplete |
| Annotation | Records and revision foundations exist; full task/workforce orchestration is incomplete |
| Quality assurance | Some review/access foundations exist; independent QA and adjudication operations remain incomplete |
| Dataset release | Immutable metadata eligibility manifests and checksums exist; full reproducible file/label delivery remains incomplete |
| Model development | Preparation UI only; no complete training execution, model registry, or validated serving pipeline. Evaluation protocol is documented; implementation remains gated |
| Clinical AI | Not a validated clinical decision-support system |
| Genomics, digital twins, climate-health | Research directions, not implemented product capabilities |

## Delivery sequence

### M1 — Secure platform and collection foundation

Prioritize identity, project isolation, RLS and storage verification, safe file intake, provenance, remediation, and recovery procedures.

### M2 — Dataset curation and annotation operations

Complete curation queues, task templates, guideline versioning, work-unit assignment, workload operations, annotation workspaces, and revision provenance.

### M3 — Quality assurance and dataset delivery

Implement independent review, sampling, disagreement and adjudication, defined quality metrics, release gates, immutable versions, reproducible packaging, and controlled export.

### M4 — Model training and evaluation

Use the [research dataset and model-evaluation protocol](../architecture/research-dataset-evaluation.md) to define task/reference standards, immutable release lineage, patient-level leakage controls, subgroup metrics, and governance. Implement reproducible splits, training orchestration, experiment tracking, evaluation, and model artifact governance only on top of approved dataset releases.

### M5 — Scale operations and domain expansion

Evaluate workforce and customer operations, partner integrations, low-bandwidth workflows, and AI-assisted annotation. Expand domains only with appropriate partnerships and governance.

## Active planning sources

The canonical milestone plan is [`planning.md`](../../planning.md). The canonical engineering backlog is [`tasks.md`](../../tasks.md). This page is a summary and should not become a competing task tracker.

## Change control

Update this page when a milestone changes or a capability is verified as shipped. Avoid converting planned work into present-tense product claims. Record evidence through merged code, tests, deployment verification where relevant, and operational governance evidence.
