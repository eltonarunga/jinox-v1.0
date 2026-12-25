# JinoX AI Wiki

Welcome to the project guide for **JinoX AI**.

JinoX is an AI data operations platform and managed data services business, initially focused on oral and craniofacial health in an East African research context. Its near-term purpose is to help teams turn fragmented domain data into reliable, traceable datasets through governed collection, curation, annotation, quality assurance, and delivery.

> **Prototype data restriction:** Do not upload real patient data, identifiable clinical records, radiographs, scans, genomic data, or other sensitive health information. File inspection, malware scanning, and robust de-identification are not complete. Use synthetic data only until the relevant controls and project-specific governance are verified.

## Start here

- [Product overview](Product-Overview.md) — what JinoX is, who it serves, and what it does today.
- [Platform architecture](Architecture.md) — application stack, system boundaries, and security invariants.
- [MedGemma integration](MedGemma-Integration.md) — current provider foundation, intended role, and validation requirements.\n- [Research dataset and model evaluation](../architecture/research-dataset-evaluation.md) — dataset contract, benchmark design, leakage controls, metrics, and governance gates.
- [Workflows and modules](Workflows.md) — current workspaces and the intended data-operations lifecycle.
- [Data governance and security](Governance.md) — privacy, permitted use, access, and release principles.
- [Developer guide](Developer-Guide.md) — local setup, quality checks, and contribution workflow.
- [Roadmap and implementation status](Roadmap.md) — shipped foundations, known gaps, and sequencing.
- [FAQ](FAQ.md) — common product and engineering questions.

## Product lifecycle

**Collect → Curate → Annotate → Review / QA → Package and deliver → Prepare, train, and evaluate models**

This is the target operating lifecycle. Not every stage is fully implemented. The repository currently provides partial foundations for project management, intake, dataset metadata/items, annotation records and revisions, review/access controls, case-linked records, and training preparation. Complete workforce-scale orchestration, independent QA, controlled dataset export, and model-training execution remain incomplete.

## Source-of-truth documents

These wiki-style pages are an orientation layer. For detailed specifications, use the maintained documents in the repository:

- [Repository README](../../README.md)
- [Documentation index](../README.md)
- [Product operating model](../product/operating-model.md)
- [Architecture guide](../architecture/README.md)
- [MedGemma integration](../architecture/medgemma-integration.md)\n- [Research dataset and model evaluation](../architecture/research-dataset-evaluation.md)
- [Data governance](../architecture/data-governance.md)
- [Planning](../../planning.md)
- [Engineering backlog](../../tasks.md)

When a summary here conflicts with code or a more detailed maintained specification, verify the current implementation and update the documentation rather than assuming the feature exists.
