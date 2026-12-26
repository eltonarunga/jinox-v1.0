# MedGemma integration

**Status:** Provider foundation plus gated synthetic research smoke-test route; live inference remains unverified.  
**Last reviewed:** 2026-12-26  
**Scope:** Research and engineering integration, not clinical deployment.

## Purpose

MedGemma is an upstream medical multimodal model that JinoX can evaluate as one component of its oral and craniofacial research stack. It does not replace JinoX's data operations, dataset governance, dental-specific validation, or future domain adaptation work.

The server-side provider adapter calls an operator-managed, OpenAI-compatible inference gateway. A new project-scoped smoke-test route can invoke it only when two explicit server flags are enabled. The route accepts no arbitrary prompt, image, asset ID, or clinical record. It runs one fixed synthetic text fixture and does not persist output.

## Model selection

The current upstream family is MedGemma 2, built on Gemma 4:

- **MedGemma 2 E4B:** compact multimodal model intended for edge, mobile, and local developer deployments.
- **MedGemma 2 26B MoE (A4B):** larger server-oriented model with approximately 4B active parameters per token.

The deployment choice must be based on measured latency, memory, throughput, cost, privacy, and evaluation results. A model name or successful API response is not evidence of clinical performance.

## JinoX placement

| JinoX layer | MedGemma contribution | JinoX responsibility |
| --- | --- | --- |
| Data intake and provenance | Consume approved research text and images through a controlled gateway | Consent, lawful basis, de-identification, source metadata, access and retention |
| Multimodal research assistance | Preliminary image/text description and structured extraction experiments | Task-specific annotation schema, uncertainty capture, human verification |
| Dental research workflows | Candidate assistant for literature-grounded research and case-document summarization | Dental knowledge sources, evidence provenance, workflow permissions and reviewer sign-off |
| Model development | Baseline for downstream evaluation and possible fine-tuning | Dataset splits, benchmark design, subgroup analysis, calibration, model registry |
| Low-resource deployment | E4B is a candidate for local/edge feasibility testing | Device benchmarking, offline safety, secure model updates and local governance |
| Population intelligence | No direct population-level inference capability is assumed | Separate validated statistical models using governed, fit-for-purpose data |

MedGemma is not a dental model by default. Its published model information describes broad medical training and evaluations; this does not establish reliable performance on bitewings, periapical images, panoramic radiographs, CBCT, intraoral photographs, dental pathology, or Kenyan populations. Each modality and intended task requires its own evaluation.

## Current implementation

- `lib/ai/medgemma.ts` reads server-only environment configuration, validates a trusted HTTPS gateway, builds a bounded chat payload, and calls the configured endpoint without logging request or response content.
- `app/api/model/medgemma/status` reports gateway configuration only. It does not probe the gateway or run inference.
- `app/api/research/medgemma/smoke-test` is a POST route protected by the existing Supabase bearer-token validation and project membership check. Only `owner`, `principal_investigator`, and `researcher` roles may run it.
- The route accepts only a project UUID and the fixed `synthetic_text_smoke_test` scenario. It rejects extra request fields and never accepts images or arbitrary prompts.
- The route returns the model response to the caller with `Cache-Control: no-store`; it does not write to Supabase, dataset storage, or clinical records.
- `MEDGEMMA_ENABLED=true` and `MEDGEMMA_RESEARCH_SMOKE_TEST_ENABLED=true` are both required. Both are false by default.
- The adapter expects an operator-managed OpenAI-compatible chat-completions gateway. This is an integration contract, not a claim that Google provides this exact endpoint.
- No patient-data upload, clinical inference, automatic diagnosis, treatment recommendation, database write, or training job is connected.

## Configuration and operational controls

Set these values only in trusted server-side deployment secrets:

| Variable | Purpose |
| --- | --- |
| `MEDGEMMA_ENABLED` | Provider opt-in; must be `true` |
| `MEDGEMMA_API_URL` | Trusted HTTPS OpenAI-compatible chat-completions endpoint |
| `MEDGEMMA_MODEL_ID` | Exact model identifier deployed by the operator |
| `MEDGEMMA_API_KEY` | Optional gateway credential; never expose as a public environment variable |
| `MEDGEMMA_RESEARCH_SMOKE_TEST_ENABLED` | Additional route opt-in; must be `true` |

Use a local HTTP gateway only for local development. Do not put credentials in the URL. Do not add any `NEXT_PUBLIC_` MedGemma variables. The application must not log prompts, images, credentials, or model output.

**Before enabling the route in a deployed environment, configure gateway-side rate limiting, concurrency limits, spend limits, and request monitoring that excludes prompt and response contents.** The application route deliberately does not claim to provide a distributed rate limiter. Keep the route flag false until those controls are verified.

## Validation gates before any broader inference workflow

1. Confirm the upstream model version, model card, HAI-DEF terms, and deployment provenance.
2. Build a licensed, de-identified, expert-labelled dental evaluation set with patient and institution permissions documented.
3. Evaluate each intended modality separately, including device, site, age, sex, geography, and relevant population subgroups where ethically and statistically appropriate.
4. Report sensitivity, specificity, AUROC/AUPRC where appropriate, calibration, confidence intervals, failure modes, abstention, and inter-rater variability. Do not use a single accuracy threshold as the only gate.
5. Compare against qualified human reviewers and relevant non-generative baselines.
6. Conduct privacy, security, threat, bias, clinical safety, and regulatory reviews.
7. Keep outputs in a research sandbox until the intended use has passed independent validation and formal institutional/regulatory approval.
8. Require qualified human review and preserve model/version, prompt-template, dataset, source, and reviewer provenance for every evaluated output.

## Known upstream limitations

MedGemma is provided as a starting point for downstream healthcare development. Its outputs require independent verification and task-specific validation; published benchmark results do not establish safety for a JinoX use case. The model's usage is governed by the Health AI Developer Foundations terms, not assumed to be Apache-licensed model weights.

Official references:

- [MedGemma 2 documentation](https://developers.google.com/health-ai-developer-foundations/medgemma)
- [MedGemma 2 model card](https://developers.google.com/health-ai-developer-foundations/medgemma/model-card)
- [Health AI Developer Foundations terms and resources](https://developers.google.com/health-ai-developer-foundations)

## Next implementation stages

1. Provision and secure a MedGemma 2 test gateway in an isolated environment with enforced rate and spend limits.
2. Run the fixed synthetic smoke test from an authenticated project account.
3. Add authenticated evaluation jobs only after gateway controls, audit requirements, and approved test-asset intake are implemented.
4. Store immutable evaluation metadata and reviewer decisions in a separate research evaluation store; keep model output separate from clinical records.
5. Add reproducible dental benchmarks before considering fine-tuning or low-resource packaging.
