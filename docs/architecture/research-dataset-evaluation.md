# JinoX research dataset and model-evaluation protocol

**Status:** Research and engineering specification; not a deployed evaluation pipeline  
**Last reviewed:** 2026-12-26  
**Scope:** Synthetic-data engineering and future governed research; no clinical deployment

## 1. Purpose and decision

JinoX should build a traceable evaluation capability before it builds a dental foundation model. The first scientific asset is not a model checkpoint: it is a well-defined task, a governed dataset release, a defensible reference standard, a leakage-resistant evaluation design, and reproducible evidence.

This specification translates the JinoX six-layer research vision into a staged, testable path. It does not claim that the proposed 50,000 records, partner facilities, model performance, genomic cohorts, digital twins, or clinical reach have been achieved.

**Near-term decision:** establish a research evaluation registry around immutable dataset releases and synthetic fixtures. Do not start model training, accept patient uploads for model evaluation, or enable clinical inference as part of this documentation change.

## 2. Scope and sequencing

| Stage | Research scope | Entry gate | Exit evidence |
| --- | --- | --- | --- |
| 0. Engineering validation | Synthetic records, synthetic images, schema tests, pipeline dry-runs | No real or identifiable data | Reproducible test run, access tests, documented synthetic provenance |
| 1. Narrow dental benchmark | One well-defined task and modality, initially expert-labelled dental imaging or structured clinical observations | Project-specific ethics determination, consent/legal basis, source rights, secure intake and de-identification verification | Locked dataset release, annotation guideline, reference standard, external or temporal holdout, subgroup report |
| 2. Multimodal research | Link approved imaging and structured clinical context | Stage 1 quality and linkage gates; explicit permission for linkage and intended use | Versioned linkage protocol, missingness report, leakage audit, independent evaluation |
| 3. Environmental association | Fluoride/water measurements and appropriately governed oral-health outcomes | Source provenance, sampling design, geographic/time alignment, confounder plan | Reproducible ecological analysis with uncertainty and limits on individual-level inference |
| 4. Genomics and biological simulation | Genomic markers, microbiome, digital-twin submodels | Separate protocol, specialist partners, ethics/legal review, consent and security controls | Independent scientific review, validated narrow submodel, documented non-clinical use |
| 5. Low-resource translation | Offline/on-device feasibility and workflow evaluation | Robust external validation, human-factors evidence, regulatory assessment | Deployment-specific safety case and monitored pilot approval |

Stages are not automatic promotions. A project may remain at an earlier stage or stop when its evidence or governance is insufficient.

## 3. Dataset contract and provenance

Every research dataset must have a versioned data dictionary and manifest. At minimum, record:

- **Identity and lineage:** dataset ID, immutable release ID/number, project ID, source-system/source-study code, pseudonymous record key, source asset checksum, parent/derived record relationship, and transformation history.
- **Modality:** declared modality and subtype (for example panoramic, periapical, bitewing, CBCT, intraoral photograph, structured clinical observation, environmental sample, genomic marker set).
- **Collection context:** collection date or approved date precision, facility/site code, county or approved geographic resolution, device/acquisition protocol where relevant, and source method.
- **Governance:** consent or other lawful basis, ethics determination and reference, approved purpose, permitted recipients, licence/rights, retention rule, withdrawal state, and approval evidence reference. A UI status or self-attestation is not proof of approval.
- **Quality:** validation outcome, missingness, duplicate status, image/file integrity, de-identification review, annotation schema and guideline version, reviewer/adjudication status, and known limitations.
- **Release:** manifest version, record count and counting method, item checksums, creation timestamp, creator/approver, and cryptographic manifest checksum.

Do not put names, direct identifiers, raw consent documents, original filenames, storage paths, signed URLs, free-text clinical notes, or genomic sequences in a public manifest. Pseudonymous keys remain sensitive and must be access-controlled. Keep the re-identification key outside JinoX research workspaces under the responsible institution's controls.

### Modality-specific minimums

| Modality | Required context | Important quality risks |
| --- | --- | --- |
| Dental radiograph | Image type, acquisition/site/device context, indication, tooth/region scope, image-quality grade, expert label and guideline version | Positioning, exposure, artefacts, duplicate views, patient leakage, device/site shift |
| Intraoral photograph | View/site, capture device and protocol, lighting/focus/coverage, region, expert label | Colour/lighting shift, incomplete field, blur, inconsistent framing |
| Clinical observation | Controlled category/code, observation date, unit and source, assessor role, linkage key | Inconsistent terminology, missingness, copied text, temporal ambiguity |
| Environmental sample | Sample-site code, county/sub-county resolution, water source, sample date, assay/source, units and method | Sampling bias, seasonality, assay variation, spatial misalignment, ecological fallacy |
| Genomic data | Approved assay/platform, variant/reference build and QC metadata, ancestry/population context only where lawfully and scientifically justified | Re-identification, population stratification, consent scope, small-cell disclosure, batch effects |

Raw genomic data is out of scope for the current prototype and must not be uploaded. It requires a separate restricted architecture and governance approval.

## 4. Reference standards and annotation quality

A model score is only as defensible as its target label.

1. Define the intended research question, unit of analysis, inclusion/exclusion criteria, label ontology, and clinically meaningful decision threshold before annotation.
2. Write task-specific annotation guidelines with positive, negative, indeterminate, and not-assessable states where appropriate. Do not force uncertain cases into a binary label.
3. Record annotator qualification, guideline version, annotation timestamp, and provenance for every label.
4. Use independent review for a pre-specified sample and adjudicate disagreements through an appropriately qualified expert. Preserve original labels and adjudicated outcome; do not overwrite history.
5. Measure agreement using a statistic appropriate to the label type and sampling design (for example Cohen's kappa for two raters on suitable categorical data, weighted kappa for ordinal labels, or intraclass correlation for suitable continuous measures). Report prevalence effects and confidence intervals; do not treat one coefficient as universal quality.
6. For diagnostic research, specify the reference standard and its limitations. A single reader's annotation is not automatically ground truth. Where feasible, use consensus or adjudication and report reader disagreement.

## 5. Split design and leakage prevention

Split design must follow the scientific question and be frozen before model selection.

- Separate patients/participants, not merely images or rows, across training, validation, and test sets whenever multiple records can belong to one person.
- Keep all linked modalities and longitudinal observations for a participant in the same partition unless a pre-registered temporal design explicitly tests future observations.
- Where feasible, reserve entire facilities, devices, counties, or collection periods for external/temporal evaluation to measure transportability.
- Deduplicate using content checksums and suitable perceptual/record-linkage methods before splitting. Document false-match review and limitations.
- Fit preprocessing, imputation, normalization, feature selection, and threshold selection only on training/validation data. Never tune on the final test set.
- Preserve an immutable split manifest with pseudonymous record keys, dataset release ID, algorithm/version, random seed, split rationale, exclusion counts, and checksum. Keep the manifest access-controlled.
- Do not expose test labels or test-set membership to model developers during iteration. Define who may unlock the final evaluation and under what audit event.
- Report whether the evaluation is internal, temporal, geographic, device-held-out, or external. These are not interchangeable.

## 6. Evaluation protocol and metrics

Every evaluation record must declare the task, target population, intended use, comparator, unit of analysis, cohort, reference standard, dataset release, split manifest, model artifact, code revision, preprocessing, configuration, threshold policy, metric definitions, uncertainty method, and protocol version.

Choose metrics by task and prevalence. Do not use a single headline accuracy or AUROC as a deployment decision.

| Task type | Core measures to consider | Required interpretation |
| --- | --- | --- |
| Binary classification | Sensitivity, specificity, AUROC, AUPRC, PPV, NPV, confusion matrix, calibration | State prevalence, operating threshold, confidence intervals, and false-negative/false-positive consequences |
| Multi-class classification | Per-class sensitivity/precision/recall, macro and weighted F1, confusion matrix, calibration where applicable | Show class imbalance and rare-class performance; avoid hiding failures in averages |
| Segmentation/detection | Dice/IoU, sensitivity by lesion/object size, false positives per image, localization error | Define matching rules, size strata, and reader adjudication |
| Risk prediction | Calibration plot, calibration slope/intercept, Brier score, discrimination, decision-curve analysis where justified | Specify time horizon, competing risks, censoring, baseline risk and clinical comparator |
| Regression/continuous outcome | MAE/RMSE, bias, calibration/residual analysis, limits of agreement where appropriate | Preserve units, range, clinically meaningful error and heteroscedasticity |
| Environmental association | Effect estimates, uncertainty, sensitivity analyses, spatial/temporal diagnostics | Separate ecological association from individual prediction and causal claims |

For all relevant tasks:
- Report confidence intervals and denominators, not only point estimates.
- Pre-specify subgroup analyses that are scientifically and ethically justified (for example age band, sex where relevant, geography, facility, device, and clinically relevant population groups). Do not infer sensitive traits from names or proxies.
- Report subgroup sample sizes, missingness, uncertainty, and suppressed small cells. Avoid unsupported ranking of small populations.
- Evaluate calibration and threshold performance across subgroups; equal AUROC does not establish equal clinical utility.
- Include abstention/uncertainty behavior and out-of-distribution checks. A system should be able to say that an input is not suitable for evaluation.
- Compare with a clinically meaningful baseline and, where appropriate, expert readers or existing workflow. Do not imply superiority without a pre-specified comparison.
- Record failures, exclusions, protocol deviations, and negative results.

## 7. Experiment and model lineage

The current `research_experiments` table is a lightweight experiment log with project, optional dataset, name, hypothesis, method, model version, status, metrics JSON, notes, and actor/timestamps. It is not yet a complete reproducibility registry.

Before a schema change, define and review the following additional lineage concepts:

- exact immutable dataset release ID and manifest checksum (not only a mutable dataset ID);
- split-manifest ID and checksum;
- task definition, reference-standard version, annotation guideline version, and evaluation protocol version;
- model artifact identifier and cryptographic checksum, provider/model revision, and weights/license provenance;
- source-code commit, dependency lockfile checksum, preprocessing pipeline version, configuration and random seed;
- compute/runtime environment and relevant hardware/software versions;
- evaluation cohort, metric definitions, thresholds, uncertainty estimates, subgroup results, exclusions, and protocol deviations;
- run initiator, reviewer/approver, timestamps, access scope, retention, and audit references.

Store bulky artifacts and reports in controlled artifact storage with checksums and access policy; store metadata and lineage in the relational registry. Never place patient data or secrets in experiment notes or logs.

**No schema migration is included in this specification.** Existing experiment metadata must not be treated as proof of reproducibility. Any future migration requires a separate review of current schema, RLS, grants, audit RPCs, migration replay, and staging authorization.

## 8. Model and provider evaluation

MedGemma is one candidate baseline, not a dental-validated model and not the JinoX foundation model. Provider success, a model-generated answer, or a high aggregate metric is not validation.

A provider comparison should record:
- exact model and provider revision, licence/terms and deployment location;
- input modality and preprocessing, maximum input size, prompt/template version, and decoding settings;
- latency distribution, throughput, memory/compute, failure rate, cost, and availability;
- task-specific metrics, calibration where relevant, subgroup performance, abstention, robustness, and error analysis;
- data transfer, retention, logging, access, and contractual controls.

Compare compact/local and server-hosted candidates on the same locked evaluation protocol. No provider receives real patient data until the security, privacy, consent/legal basis, ethics, data-transfer, and project-purpose gates are independently verified.

## 9. Research governance gates

A project may enter real-data research only after its responsible institution and qualified local reviewers confirm:

- a documented ethics determination and required approvals;
- valid consent, waiver, or other lawful basis for collection, linkage, analysis, and intended model-development use;
- source rights, data-sharing terms, permitted recipients, and cross-border transfer conditions;
- a data protection impact assessment or other required privacy review where applicable;
- verified de-identification, secure file inspection, private storage, role-based access, audit, retention, incident response, and withdrawal handling;
- a named principal investigator, data steward, security contact, and independent scientific reviewer;
- a participant/community communication and complaints route.

Approval for one purpose does not automatically authorize model training, commercial reuse, open release, genomic analysis, or linkage to environmental records. Reassess each intended use. Open science does not mean unrestricted release of sensitive source data.

## 10. Release and deployment gates

A benchmark release should include protocol, data dictionary, dataset and split manifest references, annotation guideline, reference-standard method, metric definitions, confidence intervals, subgroup analysis, limitations, model/provider version, code revision, and independent review.

Clinical translation requires additional evidence beyond research evaluation: external validation in the intended setting, prospective workflow/human-factors assessment, clinical utility, safety monitoring, regulatory assessment, and an accountable clinical owner. Research scores must never be displayed as clinical readiness.

## 11. First implementation backlog

1. Keep Stage 0 synthetic-only; add fixtures and tests for dataset manifests, split manifests, and evaluation metadata without using patient data.
2. Define one narrow dental task with clinical/domain experts before selecting or collecting a dataset.
3. Audit current dataset-release and experiment records against the lineage requirements in Section 7.
4. Design a versioned evaluation metadata schema and RLS/RPC tests in a separate proposal; do not alter historical migrations.
5. Implement a reproducible offline evaluation runner only after the approved release and split artifacts exist.
6. Add a reviewable report generator with cohort flow, metric definitions, uncertainty, subgroup limitations, and reproducibility references.
7. Keep model training and clinical deployment separately gated.

## 12. Explicit non-goals

This document does not authorize or implement patient-data ingestion, genomic intake, model training, a live inference endpoint, automated diagnosis, treatment recommendations, a digital twin, environmental risk prediction, open release of patient-level data, or remote database changes.
