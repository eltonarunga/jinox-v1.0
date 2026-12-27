# JinoX AI — Google.org AI for Science vision-to-capability roadmap

**Status:** Strategic research roadmap; proposal-derived, not a delivery commitment  
**Source:** *Google.org Impact Challenge: AI for Science — JinoX AI proposal, 2026* (user-supplied proposal)  
**Planning horizon:** 24 months, conditional on funding, partnerships, ethics approvals, data rights, technical feasibility, and independent review  
**Product dependency:** The operational data platform and its release gates remain the near-term priority in [planning.md](../../planning.md) and [the multi-user MVP readiness checklist](../release/multi-user-mvp-readiness.md).

## 1. Purpose and interpretation

The 2026 proposal describes an ambitious, six-layer research programme spanning a Pan-African multimodal oral-health dataset, a foundation model, digital-twin simulation, genomic risk research, low-resource diagnostic tools, and climate-health intelligence.

This document translates that proposal into a staged research roadmap while separating four different things:

1. **Implemented foundations** — capabilities present in the repository, with their verification limitations.
2. **Research infrastructure to complete** — data operations, governance, QA, reproducibility, and partner processes needed before scientific work can be trusted.
3. **Proposed research** — hypotheses and work packages that still require protocols, data, collaborators, feasibility assessment, and funding.
4. **Validated outcomes** — evidence that must exist before scientific, clinical, public-health, or impact claims can be made.

The proposal is a vision and funding case. Its targets and descriptions are not evidence that JinoX currently has the datasets, models, facilities, deployments, scientific results, or partnerships described. This roadmap does not authorize real-patient data intake, remote database changes, clinical inference, or clinical deployment.

## 2. Strategic sequencing

JinoX's near-term product remains an AI data operations platform and managed data services workflow for oral and craniofacial research: collect, curate, annotate, independently review, package, and deliver governed datasets. Research applications should be built on that foundation rather than allowing the six-layer vision to displace the core product.

**Sequence:** secure platform and lawful data governance → reliable dataset operations → one narrow, expert-labelled research benchmark → carefully scoped multimodal research → independent scientific validation → any separately authorized translational or clinical study.

A large dataset is not automatically representative or useful. A model API is not a trained foundation model. A synthetic smoke test is not a clinical evaluation. A digital-twin concept is not a validated biological simulator. A map or association is not a causal environmental-risk model.

## 3. Proposal vision mapped to current capability

| Proposal layer | Current repository evidence | Gap / current boundary | Research direction and evidence required |
|---|---|---|---|
| **1. Pan-African multimodal dataset** | Project and dataset metadata; pseudonymous case and asset-intake foundations; structured clinical-record and environmental-measurement capture; annotation/review foundations; synthetic evaluation validators and deterministic subject-grouped splits. | These are platform foundations, not a 50,000-record dataset. Secure file inspection, de-identification, complete QA, release/export controls, effective deployed access policies, and staging multi-user verification remain incomplete. No open African oral-health dataset at proposal scale is established. | Start with one partner-approved, narrowly defined cohort and modality. Establish data dictionary, provenance, lawful basis, ethics/consent, representativeness plan, reference standard, quality thresholds, retention and withdrawal rules. Release only a reviewed, permitted, reproducible dataset version. Expand sites and modalities only after the pilot passes. |
| **2. Foundational AI model** | A server-side MedGemma provider adapter and configuration-only status endpoint exist. A gated, authenticated, fixed synthetic-text smoke-test route exists; it is disabled by default and does not persist data. Synthetic split and evaluation metadata validators exist. | No JinoX foundation model has been trained. No production inference endpoint, dental diagnostic model, clinical model validation, or >85% AUC result is established. A successful synthetic gateway smoke test proves only that a configured gateway returned text for a fixed synthetic fixture. | First define a narrow task and reference standard. Benchmark suitable existing models on governed, held-out data; report task-specific metrics, confidence intervals, calibration, subgroup performance, and external-site generalization. Only then decide whether fine-tuning or training a domain model is scientifically justified and affordable. Keep model outputs separate from human ground truth. |
| **3. Digital-twin simulation engine** | No biological oral-cavity digital-twin engine is established by the current product baseline. Existing project, dataset, and model-preparation foundations are not a simulator. | The proposal's virtual tooth, gingival, microbiome, salivary, and biochemical system is a research concept. There is no validated simulator, mechanistic model, or treatment-simulation capability to claim. | Begin with a single tractable biological question and a domain-expert model specification. Identify measurable state variables, equations or computational methods, parameter sources, uncertainty, calibration data, and falsification tests. Compare simulations with independent experimental or longitudinal observations. Do not present simulated outputs as patient-specific predictions without validation. |
| **4. Genetic risk prediction** | No genomic ingestion, genomic dataset, variant-analysis pipeline, or validated oral-health genetic risk model is established in the current baseline. | Genomic data are highly sensitive and require specific scientific justification, participant protections, access restrictions, data-transfer controls, and specialist governance. | Defer until a dedicated protocol, ethics approval, consent scope, qualified genomics partners, secure compute, data-access model, ancestry-aware analysis plan, and independent review exist. Start with a feasibility and governance study before any predictive modelling. Avoid treating population labels as biological proxies or overstating individual-level prediction. |
| **5. Low-resource AI diagnostics** | The application has data-intake and workflow foundations; MedGemma is gated provider scaffolding. | No on-device diagnostic product, validated smartphone-camera diagnostic model, community deployment, or clinical decision-support approval is established. The MVP does not provide AI-generated diagnoses, treatment recommendations, or clinical decision support. The existing diagnostics workflow records clinician-entered assessment information; it should not be described as AI diagnosis. | Treat as a later translational workstream. First establish analytical validity, external clinical validation, subgroup performance, human-factors evidence, connectivity/offline safety, cybersecurity, clinician oversight, intended-use boundaries, and applicable Kenyan regulatory review. Any pilot must be separately approved and monitored. |
| **6. Climate-health intelligence** | Structured environmental measurement capture and public-health/environmental data foundations are present in the repository. | No integrated fluoride–climate–oral-disease predictive model or validated sub-county risk map is established. Environmental data availability, spatial resolution, quality, linkage permissions, confounding, and causal interpretation remain open questions. | Begin with a descriptive, reproducible environmental dataset and a pre-registered analysis plan. Assess water-source sampling quality, temporal alignment, geographic coverage, outcome ascertainment, confounders, spatial leakage, and uncertainty. Distinguish descriptive mapping, association, prediction, and causal inference. Validate across independent areas before public-health use. |

## 4. Cross-cutting prerequisites

The six layers depend on a common foundation. These are programme gates, not optional documentation tasks.

### 4.1 Platform security and data operations

- Complete the multi-user MVP release gates. Gate A remains in progress; Gate B remains blocked pending sanitized staging schema, migration-history, and effective-grant reconciliation; Gates C and D remain in progress; Gate E has verified automated checks but outstanding operational and strict-staging evidence; Gate F is not verified.
- Keep real-patient intake disabled until lawful basis, ethics/consent, private storage, content inspection, de-identification, access controls, retention, incident response, and staging authorization are demonstrated for the specific project.
- Complete independent annotation QA, disagreement/adjudication, quality reporting, immutable dataset membership, export controls, and customer/partner delivery before claiming a research-grade dataset release.
- Use dedicated synthetic identities and fixtures for staging. Do not substitute production for staging or infer deployed RLS behaviour from migration source alone.
- Preserve provenance, auditability, data lineage, and versioned protocols. Never put patient content, identifiers, genomic data, or secrets in application logs or audit metadata.

### 4.2 Scientific governance

For every proposed study, record the research question, intended use, protocol owner, institutional partners, ethics determination, data controller/steward, consent or waiver basis, data-sharing agreement, retention/deletion rules, statistical analysis plan, reference standard, inclusion/exclusion criteria, and publication/open-release conditions.

For every model or simulator, define the unit of analysis, cohort construction, train/validation/test separation, leakage controls, baseline comparators, uncertainty, subgroup analysis, external validation, failure analysis, and stopping criteria before examining final test results.

### 4.3 Partnerships and capacity

The proposal names Kenyan institutions and national/regional partners as part of the opportunity. Those mentions are not evidence of signed agreements, access permissions, ethics approvals, or committed facilities. Before including an institution, county, facility, or investigator as a delivery partner, obtain written confirmation of role, capacity, data rights, governance responsibilities, and contribution.

## 5. Conditional 24-month programme

The phases below are a planning sequence, not a promise that all six layers will reach deployment within 24 months. Each phase has a decision gate; failure to meet it means pause, narrow, or redesign rather than silently advancing.

| Period | Primary work | Required outputs | Decision gate |
|---|---|---|---|
| **Months 0–3: Readiness and partnership design** | Close priority MVP security and operational gaps; select one research question; map partners, data rights, ethics route, modality, and feasibility; define the scientific protocol and statistical plan. | Signed partner intent/role records where applicable; protocol outline; data dictionary; risk register; synthetic end-to-end workflow; staging evidence plan; costed work packages. | No real-data collection until project-specific approvals and controls are verified. Do not begin model training or clinical pilots. |
| **Months 4–6: Governed pilot dataset** | Run a small, institutionally approved pilot for one modality/task; operationalize collection provenance, curation, expert annotation, independent QA, and controlled release. | Pilot dataset candidate; annotation guideline and reference standard; QA report; coverage/missingness analysis; reproducible manifest; documented limitations. | Independent review confirms data quality, permitted use, and sufficient feasibility to continue. Otherwise remediate or stop. |
| **Months 7–12: Narrow benchmark and environmental feasibility** | Evaluate existing models on one narrow dental task using patient/subject-separated data; conduct external-site feasibility if approved; separately assess availability and quality of fluoride/environmental data. | Benchmark report with uncertainty and subgroup analysis; error taxonomy; external validation plan/results if feasible; environmental data inventory and pre-registered descriptive analysis. | No foundation-model claim unless training is actually performed and independently evaluated. No predictive climate-health claim without suitable outcomes and validation. |
| **Months 13–18: Replication and carefully selected expansion** | Replicate the benchmark across a second site or cohort; expand modality only if governance and quality are adequate; evaluate whether a mechanistic simulation question is tractable. | Replication report; dataset version with quality/provenance package; feasibility report for one simulation hypothesis; partner-reviewed expansion plan. | Continue only if results reproduce and data/ethics/operations remain sustainable. Do not use the proposal's headline targets as a substitute for these gates. |
| **Months 19–24: Consolidation and translational decision** | Consolidate open research outputs where permitted; independent scientific review; assess genomics and low-resource translation only if prerequisites are met; document next-stage funding and sustainability. | Reproducible research package; publications/preprints where justified; permitted data/model release; independent review; next-phase decision and cost model. | Any clinical or community deployment requires a separate clinical validation, human-factors, safety, regulatory, and operational approval pathway. |

## 6. Proposal targets: preserve as aspirations until baselined

The submitted proposal lists the following 18-month targets. They are reproduced here as proposal targets, not as current results, guaranteed outcomes, or approved operational commitments.

| Proposal target | Current status | What must be defined before it can be tracked responsibly |
|---|---|---|
| 50,000+ annotated patient records/images/genomic/environmental records | Not achieved or verified in the current repository baseline. | Countable unit, deduplication, eligible modalities, lawful source, consent/waiver, quality threshold, provenance completeness, and participant-level uniqueness. |
| >85% AUC | No such JinoX model result is established. | Specific prediction task, positive class, cohort, reference standard, prevalence, confidence interval, calibration, subgroup results, external test set, and leakage controls. AUC alone is not a universal measure of diagnostic accuracy. |
| 6–10 peer-reviewed papers | Proposal target only. | Distinct research questions, authorship and partner agreements, methods quality, realistic review timelines, and publication ethics. |
| 50+ facilities using diagnostic tools | No diagnostic deployment is established. | Approved intended use, facility agreements, clinical validation, training, support, safety monitoring, regulatory pathway, and deployment definition. |
| 100,000+ patients screened | No screening programme is established. | Approved screening protocol, clinical oversight, consent, referral pathway, safety monitoring, data minimization, and denominator/reporting method. |
| 200+ institutions accessing open dataset/model API | No open dataset/model API at this scale is established. | Release rights, de-identification, access terms, API security, user definition, usage telemetry, sustainability, and permitted-use enforcement. |
| 20+ counties with fluorosis-climate risk maps | No validated predictive county risk-map programme is established. | Spatial/temporal data quality, outcome data, sampling design, confounder analysis, uncertainty, external validation, and public-health review. |

The proposal's headline epidemiological and infrastructure figures (including global oral-disease burden, Kenya dentist ratio, and Sub-Saharan African imaging-dataset share) must be independently sourced, dated, and checked for denominator and definition before reuse in external applications or public communications. This roadmap does not independently validate those figures.

The proposal requests **$2 million over 24 months**. This is a requested budget in the proposal, not evidence of an award or available funding. A fundable programme budget should be rebuilt from work packages, staff and partner effort, data collection costs, compute, security, ethics, independent evaluation, travel, dissemination, and contingencies.

## 7. Research prioritization and stop rules

Prioritize work that produces reusable evidence and strengthens the core data platform:

1. Secure, governed, quality-controlled data operations.
2. One narrow dental benchmark with expert reference labels and independent evaluation.
3. A separate environmental-data feasibility study, if suitable data and partners exist.
4. Simulation, genomics, and low-resource translation only after their distinct scientific and governance prerequisites are met.

Stop or redesign a workstream if lawful data access is unresolved, reference labels are unreliable, sample size cannot support the question, leakage cannot be ruled out, subgroup performance is unsafe, external validation fails, partner capacity is not real, or costs exceed the approved plan.

Do not optimize for raw dataset volume, headline AUC, number of facilities, or publication count at the expense of data quality, participant protection, reproducibility, and scientific validity.

## 8. External-claims policy

Until evidence changes, public and funding materials should describe JinoX as:

> An early-stage AI data operations platform for governed oral and craniofacial research, with project/dataset workflows, intake and review foundations, synthetic evaluation tooling, and gated MedGemma integration scaffolding. The broader foundation-model, digital-twin, genomics, climate-health, and low-resource diagnostic programme is proposed future research, conditional on partnerships, funding, approvals, and validation.

Do not claim that JinoX currently has a Pan-African dataset, a trained African oral-health foundation model, a validated digital twin, genomic risk prediction, clinical diagnostic deployment, 50,000 records, >85% AUC, 100,000 screenings, or 50 deployed facilities.

## 9. Relationship to existing roadmap and backlog

This document does not replace the product roadmap or MVP checklist.

- **M1–M3** in [planning.md](../../planning.md) remain the immediate execution path: secure platform, collection, curation, annotation, QA, dataset release, and delivery.
- **M4** governs reproducible model training and evaluation; the current split validators are synthetic engineering foundations, not model-training execution or a persisted evaluation registry.
- **M6 / JX-024** remains the gated home for advanced scientific AI, genomics, and simulation. This document decomposes that broad item into proposal-aligned workstreams and explicit evidence gates.
- The current MedGemma implementation remains provider scaffolding plus a gated synthetic smoke test, not a trained JinoX model or clinical capability.
- The canonical release checklist remains authoritative for security and multi-user release status.

## 10. Change control

Update this roadmap only when there is new evidence: an approved protocol, signed partner agreement, ethics determination, data-use authorization, completed pilot, independently reviewed result, validated model/simulator, or documented deployment approval. Record evidence and limitations. Do not promote a proposal target to an achieved outcome based on intent, code presence, synthetic tests, or an unverified partner discussion.
