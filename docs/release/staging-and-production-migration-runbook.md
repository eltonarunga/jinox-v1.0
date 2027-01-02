# Staging and production migration runbook

**Status:** Operational procedure  
**Scope:** Apply reviewed forward-only migrations to `jinox-staging`, then to `jinox-ai` after CI and staging verification.  
**Data rule:** Synthetic data only. Do not import real patient records.

This runbook does not authorize unreviewed schema changes. Apply only migrations that already exist in the repository and have passed clean replay plus database security tests.

## Required credentials

These values must be available as secrets. Do not paste them into chat, tickets, or git.

- Staging database URL or Supabase access token for project alias `jinox-staging`
- Production database URL or Supabase access token for project alias `jinox-ai`
- Permission to take a logical dump of `jinox-ai` before any production apply

If those credentials are absent, stop and record the missing names. Do not substitute the other environment.

## 1. Confirm the candidate

1. Confirm the pull request CI is green, including clean migration replay and `supabase/tests/mvp_security.sql`.
2. Record the exact commit SHA and migration filenames that are not yet applied.
3. Confirm the target project alias before any command: `jinox-staging` first, `jinox-ai` only after staging succeeds.

## 2. Apply to staging

1. Export the current staging migration ledger.
2. Take a staging dump if the project contains fixtures that must be restored.
3. Apply only the pending reviewed migrations, in filename order.
4. Re-run database security assertions against staging.
5. Run the disposable or staging synthetic multi-user workflow with distinct owner, researcher, and reviewer identities.
6. Stop if any required check fails. Do not continue to production.

## 3. Back up production

Before any production apply:

1. Take a logical dump of `jinox-ai`.
2. Store the dump outside the application repository.
3. Record dump timestamp, operator, commit SHA, and pending migration filenames.
4. Write the rollback steps for this specific apply before changing production.

## 4. Apply to production

1. Confirm the production ledger matches the last reviewed production state.
2. Apply the same migration filenames that passed on staging, in the same order.
3. Re-run read-only grant, RLS, and function privilege checks.
4. Do not insert synthetic fixtures into production unless a separately reviewed production smoke plan exists.
5. Keep prediction HTTP 503 and model performance reporting disabled.

## 5. Rollback

If a production apply fails or a post-apply check fails:

1. Stop further writes.
2. Restore from the dump taken immediately before the apply, or run the recorded reverse SQL if a forward-only reverse was prepared and reviewed.
3. Re-check Auth, RLS, and Storage policies against the pre-apply ledger.
4. Record the incident, dump identifier, and restored ledger.

Forward-only migrations in this repository do not automatically generate reverse SQL. The dump is the primary rollback artifact.

## 6. Current pending chain after the staging MVP baseline

Apply only after CI replay passes:

- `20261228200527_synthetic_data_closed_loop.sql`
- `20261229163029_fix_synthetic_curation_release_revision_eligibility.sql`
- `20261229211000_fix_dataset_item_researcher_update_policy.sql`
- `20261229214500_enforce_admin_import_and_source_asset_integrity.sql`
- `20261229220000_revoke_client_clinical_storage_select.sql`
- `20261229223000_create_private_quarantine_bucket.sql`

Staging already recorded earlier synthetic workflow versions. Reconcile the staging ledger by version and content before applying later files. Do not rename applied versions.
