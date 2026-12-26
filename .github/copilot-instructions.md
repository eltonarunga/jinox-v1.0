# JinoX AI — GitHub Copilot instructions

Use `AGENTS.md` as the repository-wide coding-agent contract and read `docs/release/multi-user-mvp-readiness.md`, `planning.md`, and `tasks.md` before planning work.

Prioritize the secure multi-user MVP gates over unrelated feature expansion. Map proposed work to checklist gates and inspect actual code, tests, migrations, and policies before making claims. Distinguish implemented from verified. Never mark a checklist item complete without reproducible evidence; skipped staging tests are not passes.

Use synthetic data and dedicated staging identities. Do not enable real patient-data ingestion, weaken tenant isolation/RLS, expose secrets, or change remote Supabase schema/policies without a reviewed plan and explicit authorization. Preserve existing API contracts and backend behaviour for UI-only tasks.

At session end, update the canonical readiness checklist/evidence register with commit/PR, environment, roles, commands/workflows, results, blockers, and next action. Report tests not run as not run. Do not claim clinical AI, live MedGemma inference, training, or production readiness without deployment evidence.
