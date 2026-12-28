# Supabase database workflow

## Source of truth

The ordered SQL files in `supabase/migrations/` are the maintained database change history. Do not use `schema.sql` as a bootstrap or apply it to a project: it is a deprecated prototype snapshot, not a current schema dump, and contained a permissive anonymous insert policy.

The repository does not claim that its committed migration history has been applied to every remote Supabase project. A clean local replay, a remote migration-history check, and role-based staging tests are separate validation steps.

## Safe change procedure

1. Use a disposable local or staging Supabase project with synthetic records only.
2. Inspect `supabase migration list` and the target project's existing migration history before pushing anything.
3. Replay the ordered migrations from an empty database and capture the first failing migration. Do not repair remote history by guessing or marking migrations applied without reviewing the actual schema.
4. Run the unit suite and the strict staging authorization workflow with all required synthetic fixtures.
5. Verify the expected schema, grants, RLS policies, triggers, storage policies, and RPC permissions using owner, researcher, reviewer, viewer, administrator, and unrelated test identities.
6. Only after the replay and staging checks pass should a separately reviewed deployment plan be prepared for a remote project.

## Clinical data boundary

Use synthetic fixtures only. Do not place patient records, scans, genomic data, consent documents, production identifiers, access tokens, service-role keys, or signed storage URLs in repository files, CI logs, or test fixtures.

## Current verification status

- The staging project received the narrowly scoped `20261228140838_harden_postgres_public_default_privileges` migration. It removes automatic grants to `anon` and `authenticated` for objects created by the `postgres` role in `public`; object-specific API access must be granted explicitly.
- This staging-only change does not establish that the full application migration chain replays cleanly, that strict authorization fixtures ran, or that the separate main project has been changed.
- The main `jinox-ai` project was not modified as part of this staging hardening.
- The migration inventory and baseline reconciliation remain prerequisites for a clean application-schema replay.
- A passing application CI run does not prove that migrations replay successfully or that remote RLS policies are correct.
