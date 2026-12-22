# Platform Architecture

## Architecture at a glance

JinoX currently uses a **modular monolith**. It is not a collection of separately deployed microservices.

| Layer | Current technology |
| --- | --- |
| Web application | Next.js App Router |
| UI | React, TypeScript, Tailwind CSS |
| Authentication | Supabase Auth |
| Relational data | Supabase PostgreSQL with Row Level Security (RLS) |
| Object storage | Private Supabase Storage with short-lived signed URLs |
| Hosting | Vercel |
| Source control and CI | GitHub and GitHub Actions |

The architecture should remain simple until measured workload, reliability, isolation, or scaling requirements justify additional infrastructure.

## Logical data-operations flow

The target logical flow is:

**Customer/project → Collection/intake → Validation/curation → Dataset registry → Annotation orchestration → Annotators/domain experts → Independent QA/adjudication → Quality gates/versioning → Dataset delivery**

Approved dataset versions may later feed:

**Dataset splits → Model training/experiments → Evaluation → Model artifact registry**

Identity, access control, governance, and audit apply across the lifecycle.

This is a target architecture, not evidence that every component is implemented or deployed.

## Repository map

| Path | Responsibility |
| --- | --- |
| `app/` | Next.js routes, pages, and API handlers |
| `components/` | Shared UI and feature components |
| `lib/` | Supabase clients, validation, and shared application logic |
| `supabase/migrations/` | Ordered database and RLS migrations |
| `tests/unit/` | Unit tests for validation and shared rules |
| `tests/integration/` | Staging-oriented authorization and workflow tests |
| `docs/` | Product, architecture, governance, and testing documentation |
| `design.md` | Product and interaction design specification |
| `planning.md` | Milestones and delivery strategy |
| `tasks.md` | Actionable engineering backlog |

## Engineering boundaries

- Keep browser and server Supabase clients separate.
- Authenticate and authorize on the server; UI visibility is not authorization.
- Enforce data access through server-side checks and database RLS.
- Do not trust client-supplied owner IDs, role names, file paths, or workflow states.
- Keep service-role credentials server-only.
- Preserve source provenance, annotation revisions, review decisions, and dataset lineage.
- Use migrations for schema changes; a committed migration is not proof that it has been applied remotely.
- Keep training compute outside the interactive web request lifecycle if/when training infrastructure is implemented.

## Security invariants

- Patient-linked records and source assets are private by default.
- Access must be scoped to the authenticated identity, project, role, purpose, and resource.
- Signed URLs must be short-lived and issued only after authorization.
- Dataset export and training access must be purpose-limited and auditable.
- Pseudonymized health data is not automatically anonymous.
- Tests, logs, analytics, and screenshots must not contain real patient data or secrets.

## AI and model integration status

The current repository does not provide a validated clinical model-serving pipeline or a complete model-training system. The training workspace is preparation-only. Do not imply that Gemma, MedGemma, or another model is integrated unless a concrete provider adapter, inference path, evaluation evidence, and corresponding code are present and verified.

For detailed implementation guidance, see [the architecture guide](../architecture/README.md).
