# JinoX AI — coding agent operating instructions

Before making changes, read:
1. `docs/release/multi-user-mvp-readiness.md` — canonical MVP definition, release gates, checklist, evidence register, and session handoff.
2. `planning.md` — product direction and milestone dependencies.
3. `tasks.md` — prioritized engineering backlog and known blockers.
4. Relevant architecture, security, database, and product documents linked from those files.

## Required behaviour

- Treat the multi-user MVP readiness document as the source of truth for release status.
- At session start, inspect the live repository state: branch, commit, working tree, open PRs, and CI. Prior conversation summaries are context, not evidence of current repository state.
- For each requested task, identify the relevant MVP gate and checklist item. Prefer work that closes a P0/P1 release gate over unrelated feature expansion.
- Read the actual implementation, tests, migrations, and route/policy call sites before changing them. Do not infer security from UI visibility or naming.
- Keep product claims aligned with shipped and verified code. Clearly distinguish implemented, implemented-but-unverified, planned, disabled, and deferred capabilities.
- Do not mark checklist items `Verified` without reproducible evidence that meets the checklist's acceptance criteria. A skipped test is `Not run`, never `Passed`.
- At session end, update the checklist/evidence register with the exact commit or PR, environment, test identities/roles, command or workflow, result, and remaining work. If no item is verified, record no completion.
- In the final response, state what changed, what was tested, what was not tested, outstanding blockers, and the next checklist item.

## Security and data constraints

- Use synthetic data and dedicated staging accounts for testing.
- Do not ingest real patient data until project-specific legal basis, ethics/consent, de-identification, file inspection, storage, access, retention, and incident controls are verified.
- Never expose secrets, tokens, patient identifiers, or private asset contents in logs, tests, screenshots, or documentation.
- Never weaken RLS, tenant isolation, role checks, signed URL restrictions, or self-review restrictions to make a workflow pass.
- Do not apply remote Supabase migrations, change deployed RLS/storage policies, or mutate remote database state without a reviewed migration, verified migration history, and explicit user authorization.
- Historical migrations that reference unresolved legacy tables must remain blocked pending a sanitized staging schema/migration-history export and a reviewed baseline decision.
- Preserve API paths, request/response contracts, status codes, and existing backend behaviour for presentation-only work.

## Engineering workflow

- Keep changes narrow and reviewable; preserve newer main-branch work.
- Run the applicable unit tests, type check, lint, build, and security audit.
- Run dedicated staging integration/authorization tests when credentials and fixtures are available; explicitly report when they are unavailable or skipped.
- Verify the actual PR checks and merge state before claiming success.
- Do not merge a PR merely because ordinary CI is green when required staging gates remain unverified.
- Do not claim MedGemma, training, evaluation, diagnosis, or clinical inference is operational unless a real configured deployment and relevant tests prove it.

## Required session summary

1. Checklist IDs/gates addressed.
2. Changes and commit/PR references.
3. Tests run and exact outcomes.
4. Tests skipped or unavailable.
5. Checklist status changes with evidence.
6. Blockers and next action.
