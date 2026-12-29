# Strict staging authorization test runbook

**Purpose:** Execute the manual, fail-closed staging authorization workflow and capture evidence for JinoX MVP Gates A, C, and D.

**Workflow:** `.github/workflows/staging-integration.yml`  
**Test command:** `npm run test:integration`  
**GitHub environment:** `jinox-staging`  
**Data rule:** Dedicated staging project and synthetic fixtures only. Never use production credentials, production records, or real patient data.

## 1. Preconditions

Before configuring secrets or running the workflow:

- Confirm the Supabase project is a dedicated staging project, not production.
- Confirm its schema and applied migration history have been reconciled and reviewed. The workflow tests current authorization behaviour; it does not validate migration replay or prove the deployed schema matches tracked migrations.
- Prepare synthetic users for owner, principal investigator, researcher, reviewer, viewer, unrelated user, and the asset-review administrator/non-administrator roles.
- Confirm each token belongs to the intended test user and that each user has only the intended role and membership.
- Prepare synthetic project, dataset, item, asset, annotation, curation, and release fixtures matching the test names below.
- Record fixture IDs and their expected initial states in a restricted staging run record. Do not put tokens, keys, signed URLs, or other secrets in that record.
- Confirm the fixture set is disposable and can be restored or recreated after a run. The tests intentionally exercise state changes, including annotation review, assignment, asset review, curation, and release behaviour.
- Assign an operator who can restore the fixture set if a run fails partway through.

Do not run this workflow against production or against a staging project containing patient information.

## 2. Configure GitHub environment secrets

Add the following as **environment secrets** in the repository's `jinox-staging` environment. Do not add their values to repository files, workflow YAML, pull-request comments, issue comments, or logs.

### Project and identity fixtures

- `JINOX_TEST_SUPABASE_URL`
- `JINOX_TEST_SUPABASE_ANON_KEY`
- `JINOX_TEST_SUPABASE_SERVICE_ROLE_KEY`
- `JINOX_TEST_PROJECT_ID`
- `JINOX_TEST_DATASET_ID`
- `JINOX_TEST_OWNER_TOKEN`
- `JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN`
- `JINOX_TEST_RESEARCHER_TOKEN`
- `JINOX_TEST_REVIEWER_TOKEN`
- `JINOX_TEST_VIEWER_TOKEN`
- `JINOX_TEST_UNRELATED_TOKEN`

### Gate A project ownership and PI-management fixtures

- `JINOX_TEST_PI_MANAGEMENT_PROJECT_ID` — a synthetic project owned by the configured owner identity, with distinct owner, principal-investigator, researcher, reviewer, and viewer memberships.
- `JINOX_TEST_PI_MANAGEMENT_DATASET_ID` — a synthetic dataset in that project for PI manager-permission tests.
- `JINOX_TEST_OWNER_INVARIANT_PROJECT_ID` — a dedicated disposable project owned by the configured owner identity. The owner-invariant test remains disabled unless the separate `JINOX_TEST_OWNER_GUARD_ENABLED` environment variable is explicitly set to `1` after a reviewed safeguard migration is installed.

The PI-management project and dataset IDs are required by strict mode. Confirm the owner and PI are different Auth users and verify every role membership before dispatch.

### Optional direct audit-write denial probes

These tests attempt writes and must remain disabled unless all three protected **environment variables** in `jinox-staging` are explicitly set to `1`:

- `JINOX_TEST_AUDIT_INSERT_DENIALS_ENABLED` — operator opt-in for the member, unrelated-user, and anonymous direct-insert denial probes.
- `JINOX_TEST_AUDIT_SCHEMA_RECONCILED` — confirms the staging audit table schema, applied migration history, effective grants, and RLS policies have been reviewed against the test assumptions.
- `JINOX_TEST_DISPOSABLE_STAGING` — confirms the target is isolated disposable staging and can be reset after the write probes.

The workflow exports these protected variables to the test process. The test still skips unless all three are exactly `1` and the PI fixtures are present. Do not enable them on production, shared staging, or any environment containing patient data. A passing run is meaningful only if the run log confirms the probes executed rather than skipped.

### Assignment and asset access fixtures

- `JINOX_TEST_ASSIGNED_ITEM_ID`
- `JINOX_TEST_ASSIGNED_ASSET_ID`
- `JINOX_TEST_PENDING_ASSET_ID`
- `JINOX_TEST_SUBMITTED_ANNOTATION_ID`
- `JINOX_TEST_DRAFT_ANNOTATION_ID`

### Asset-review role and transition fixtures

- `JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN`
- `JINOX_TEST_ASSET_REVIEW_NON_ADMIN_TOKEN`
- `JINOX_TEST_ASSET_REVIEW_OWNER_TOKEN`
- `JINOX_TEST_ASSET_REVIEW_ADMIN_SELF_OWNED_ID`
- `JINOX_TEST_ASSET_REVIEW_APPROVE_ID`
- `JINOX_TEST_ASSET_REVIEW_REJECT_ID`
- `JINOX_TEST_ASSET_REVIEW_QUARANTINE_ID`
- `JINOX_TEST_ASSET_REVIEW_CONCURRENT_ID`

### Curation fixtures

- `JINOX_TEST_CURATION_DATASET_ID`
- `JINOX_TEST_CURATION_ELIGIBLE_ITEM_ID`
- `JINOX_TEST_CURATION_INELIGIBLE_ITEM_ID`
- `JINOX_TEST_CURATION_OWNER_TOKEN`
- `JINOX_TEST_CURATION_REVIEWER_TOKEN`
- `JINOX_TEST_CURATION_RESEARCHER_TOKEN`
- `JINOX_TEST_CURATION_UNRELATED_TOKEN`

### Annotation and release fixtures

- `JINOX_TEST_ANNOTATION_STALE_SUBMITTED_ID`
- `JINOX_TEST_ANNOTATION_WRONG_ASSIGNEE_ID`
- `JINOX_TEST_ANNOTATION_ACCEPT_ID`
- `JINOX_TEST_ANNOTATION_CHANGES_REQUESTED_ID`
- `JINOX_TEST_ANNOTATION_ACTIVE_REASSIGN_ITEM_ID`
- `JINOX_TEST_ANNOTATION_QUEUED_ASSIGN_ITEM_ID`
- `JINOX_TEST_ANNOTATION_NEW_ASSIGNEE_ID`
- `JINOX_TEST_RELEASE_DATASET_ID`
- `JINOX_TEST_RELEASE_STALE_ITEM_ID`
- `JINOX_TEST_RELEASE_ELIGIBLE_ITEM_ID`

The workflow itself sets `JINOX_REQUIRE_STAGING_TESTS=1`, `JINOX_REQUIRE_ANNOTATION_WORKFLOW_TESTS=1`, and `JINOX_REQUIRE_STORAGE_INTEGRITY_TESTS=1`. The storage integrity tests reuse the configured owner, unrelated-user, and pending-asset fixtures. Do not weaken or remove these flags to make a run pass.

## 3. Validate fixture state before execution

Use the test source as the authoritative fixture contract:

- `tests/integration/research-access.test.mjs`
- `tests/integration/annotation-workflow.test.mjs`

At minimum, confirm:

- Owner and project-role tokens map to the intended staging users and memberships.
- The unrelated user has no membership or indirect access to the configured project.
- The assigned item, approved asset, and pending asset belong to the configured staging project/dataset and have the expected initial states.
- The pending asset's private object exists; its case remains open and consent-eligible. The storage integrity tests create and clean up a synthetic orphan object under this case.
- The asset-review fixture IDs are distinct and in the expected pending states; the concurrent-review fixture is reserved for the concurrency test.
- The curation dataset has one eligible and one ineligible synthetic item.
- The annotation fixtures represent the exact preconditions in their test names (stale submitted revision, wrong assignee, current submitted revision for acceptance, current submitted revision for changes requested, active item, queued item).
- The queued assignment target is a project researcher and the test will not collide with another run.
- Release fixtures include an item whose latest revision is stale/draft and a separate eligible item.

Do not run concurrent workflow executions against the same fixture set. Tests that change state can invalidate later assertions or leave fixtures unsuitable for reruns.

## 4. Run the strict workflow

1. Open GitHub Actions in the repository.
2. Select **Staging Authorization Integration Tests**.
3. Select **Run workflow** on the intended branch/commit after confirming the code has passed normal CI.
4. Confirm the run is using the protected `jinox-staging` environment.
5. Wait for the `Strict staging authorization tests` job to finish.
6. Inspect the test output and confirm all expected tests ran. A green job with skipped tests is not sufficient for a gate to be marked verified.
7. Confirm the workflow did not expose credentials, tokens, signed URLs, or sensitive fixture data in logs.

If any required variable is missing, the strict workflow must fail rather than silently count skipped tests as success. Do not resolve a failure by disabling required-test flags or substituting production credentials.

## 5. Evidence to record

For each run, record:

- Date/time (UTC), workflow run URL and run ID.
- Commit SHA tested.
- Staging project identifier in a restricted record (never credentials).
- Confirmation that the environment was dedicated staging and fixtures were synthetic.
- Test counts: passed, failed, skipped. Include skipped test names and reasons; for Gate verification, required tests must have zero skips.
- Covered roles and scenarios, including unrelated-user denial, role boundaries, asset access, review transitions, annotation assignment/review, curation, release behaviour, registered-object overwrite/delete denial, and orphan cleanup.
- Any failure, incident, fixture restoration, and rerun reference.
- Operator and reviewer sign-off.

Link the evidence from `docs/release/multi-user-mvp-readiness.md`. Do not mark a gate verified based only on a successful workflow conclusion; the test report must demonstrate that the relevant tests actually executed and passed.

## 6. After the run

- Restore or recreate all mutated fixtures from the documented synthetic baseline.
- Verify the staging project is still isolated and contains no real patient data.
- Rotate any token that may have been exposed; investigate unexpected access or fixture changes before rerunning.
- Keep the run record access-restricted and redact secrets and personal data.
- If the workflow passes, update only the specific acceptance criteria supported by its tests. It does not establish migration replay, production deployment configuration, backup/restore readiness, malware scanning, DICOM de-identification, or the absence of untested authorization paths.

## 7. Current limitations

This workflow is manually dispatched and uses pre-provisioned fixtures. It is not a disposable database provisioner and does not reset its own state. It does not validate the actual schema against the migration chain, and it does not replace independent review of effective RLS policies, Storage policies, grants, or deployed configuration. Those checks remain separate release dependencies.
