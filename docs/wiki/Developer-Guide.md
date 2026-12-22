# Developer Guide

## Requirements

- Node.js 20 or later.
- npm.
- Git.
- Access to the repository.
- Supabase project configuration appropriate to the task. Never use production credentials for local experiments or tests.

## Local setup

```bash
git clone https://github.com/eltonarunga/jinox-v1.0.git
cd jinox-v1.0
npm install
cp .env.example .env.local
npm run dev
```

Configure only the Supabase URL and public anon/publishable key required by the application. Consult [`.env.example`](../../.env.example) for variable names and exposure notes. Never expose a service-role key through browser code or a `NEXT_PUBLIC_*` variable.

## Quality checks

Run the applicable checks before opening a pull request:

```bash
npm run test:unit
npm run test:integration
npm run type-check
npm run lint
npm run build
```

Integration tests require dedicated staging credentials and synthetic fixtures. If required variables or fixtures are missing, a skipped integration suite is not evidence that authorization policies are correct.

## Contribution workflow

1. Read the [product operating model](../product/operating-model.md) and relevant architecture documentation.
2. Confirm whether the requested behavior is implemented, incomplete, or only planned.
3. Create a focused branch from the latest `main`.
4. Keep changes small and avoid mixing unrelated frontend, backend, schema, and governance work.
5. Add or update tests for changed behavior.
6. Update documentation when routes, workflows, environment variables, permissions, or limitations change.
7. Open a pull request with scope, rationale, risks, and validation evidence.
8. Merge only after required CI checks and review conditions are satisfied.

## Database and environment safeguards

- Do not run migrations or mutate a database as part of a frontend-only change.
- Do not use production Supabase for development or testing.
- Use a dedicated staging environment and synthetic identities/data for integration tests.
- Do not claim a remote migration was applied because a migration file exists in the repository.
- Do not commit secrets, real patient data, signed URLs, or private storage links.

## Frontend-only change expectations

A presentation-only change should not alter API requests, form semantics, validation, authentication, authorization, data writes, database state, or clinical meaning. State this explicitly in the PR and verify the diff.

## Documentation maintenance

Keep this guide aligned with `package.json`, CI workflows, and the current environment template. If commands or variables change, update this page and the repository README in the same change.
