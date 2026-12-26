# Staging authorization test matrix

## Scope
This matrix translates the repository's authorization intent into staging tests. It is a test plan, not evidence that policies or functions currently pass. Use synthetic accounts, projects, cases, assets, and datasets only.

## Required synthetic identities
- Global administrator. The admin must not upload the ordinary approve/reject/quarantine/concurrency fixtures. A separate admin-owned pending asset is required for the self-review denial test.
- Project owner / manager
- Project principal investigator
- Project researcher
- Project reviewer
- Project viewer
- Assigned researcher
- Unassigned researcher
- User from a separate project
- Clinical asset owner/uploader

Keep identities distinct when a test depends on separation of duties. A reviewer must not be the annotator for the same annotation. For asset review, use owner-uploaded assets for normal admin review decisions, and the separate admin-owned asset only to test that an administrator cannot review their own upload.

## Test matrix

| Surface | Positive test | Negative / boundary test |
|---|---|---|
| Project membership | Owner adds eligible project member | Non-owner cannot add or alter membership |
| Project metadata | Member can view own project | Non-member cannot read project metadata |
| Dataset metadata | Member can view datasets in own project | Cross-project dataset reads denied |
| Experiments and consent metadata | Owner and principal investigator can read records in a managed project if PI management is approved | Researcher, reviewer, viewer and unrelated user cannot create or read restricted governance records |
| Audit records | Manager-created experiment/consent operation writes its matching audit row atomically | Non-manager cannot manufacture audit rows; failed governance write leaves no partial record |
| Clinical case | Owner creates and reads own case | Another user cannot read, alter, or delete it |
| Asset intake | Owner uploads asset to own open case with consent/waiver | No consent, closed case, wrong owner, or client-set approval state rejected |
| Storage | Owner accesses own authorized object | Other user and unrelated project access denied |
| Asset approval | Separate global admin reviews an owner-uploaded pending asset | Uploader cannot review; non-admin cannot decide; admin cannot review the admin-owned self-review fixture; repeat decision blocked |
| Dataset item | Manager adds approved owned asset and valid assignment | Pending/quarantined assets and non-members cannot be added |
| Assignment | Manager assigns to researcher in project | Cross-project or non-researcher assignment rejected |
| Annotation | Assigned researcher saves draft and submits | Unassigned user, wrong project, or non-researcher cannot write |
| Annotation edits | Researcher edits own draft | Submitted/reviewed work cannot be edited outside allowed transition |
| Review | Eligible reviewer reviews submitted annotation | Annotator cannot review own work; direct insert blocked if RPC is required |
| Curation | Reviewer/manager records decision with rationale | Unauthorized roles, invalid decisions, or missing rationale rejected |
| Release | Eligible workflow creates release manifest | Empty manifest, unauthorized creation, duplicate release number/hash rejected |
| Append-only history | Read permitted curation/review/release history | Update/delete attempts against immutable history rejected |
| Audit | Successful and denied governance transitions produce expected records | Missing, mismatched, or cross-transaction audit records rejected |

## Research API endpoint matrix

All four research API route handlers use `getResearchContext`: a bearer token is validated by Supabase Auth, and the same user JWT is used for the subsequent RLS-protected query or RPC.

| Route | Operation | Source-level access rule | Required staging assertion |
|---|---|---|---|
| `/api/research/projects` | GET | Returns only projects visible through project-membership RLS | Each member sees their own project; unrelated user and global admin without membership see none |
| `/api/research/projects` | POST | Authenticated caller creates a project with their own `auth.uid()` as owner through an invoker RPC | New project owner and owner-membership row match caller; unauthenticated caller is rejected |
| `/api/research/datasets` | GET | Project members can read dataset metadata | Owner, PI, researcher, reviewer and viewer can read only datasets in their projects; cross-project reads denied |
| `/api/research/datasets` | POST | Dataset insert policy uses `research_can_manage_project` (owner/PI), but the audited registration RPC also inserts into `research_audit_logs`, whose insert policy is owner-id-only | Owner succeeds; PI is expected to be blocked by the audit policy in current source; researcher, reviewer, viewer and unrelated user cannot |
| `/api/research/experiments` | GET | Initial migration policy remains `owner_id = auth.uid()` | Current source indicates owner-only visibility; PI positive case is pending role-intent decision |
| `/api/research/experiments` | POST | Invoker RPC inserts experiment and audit row; both policies are owner-id-only in the initial migration | Owner succeeds; PI is expected to be denied by current source; non-manager roles denied; verify no partial experiment or audit row after denial |
| `/api/research/governance/consents` | GET | Initial migration policy remains `owner_id = auth.uid()`; route error text says owner/PI | Owner succeeds; PI expected to be denied by current source until permission intent/policy is reconciled |
| `/api/research/governance/consents` | POST | Invoker RPC inserts consent and audit row; both policies are owner-id-only in the initial migration | Owner succeeds; PI expected to be denied by current source; researcher, reviewer and viewer denied; verify no partial consent or audit row after denial |

Global profile `admin` is not a project membership role. Global administration of profiles and the separate global asset-review workflow must not implicitly grant access to project datasets, experiments, consents, clinical assets or private storage objects.

## Role-policy alignment note

The current SQL source is inconsistent: the project manager helper includes owners and principal investigators, and the direct dataset insert policy uses it. However, the dataset registration RPC, experiment RPC and consent RPC all write to `research_audit_logs`, whose insert policy remains owner-id-only. The experiment and consent tables also have owner-id-only policies. The API's consent error text suggests PI access, but source does not grant it through these policies. The PI positive cases in the integration suite deliberately expose this gap across dataset registration, experiment creation and consent recording. Do not change RLS until product permission intent is explicitly approved; if PI access is intended, use a forward-only migration and test both table access and audited RPC transactions.

The owner-membership invariant test is an acceptance test only. No SQL migration has been committed to install the trigger; generate it with `supabase migration new` after reconciling the deployed schema and migration history.

## Execution expectations
1. Run tests against the staging project only.
2. Record the test case, role, expected result, actual result, and evidence for each case.
3. Assert both returned data and database state; a denied API response alone does not prove state was unchanged.
4. Test direct table access and RPC paths separately where both exist.
5. Include cross-project cases and role combinations; do not only test a happy path.
6. Treat missing test configuration as a hard failure in staging runs, not a silent skip.
7. Keep credentials out of logs and test output.

## Release gate
Do not declare staging authorization validated until every required case has a recorded result. Any unexpected allow, state change after a denied operation, or unexplained skip is a blocker. This matrix does not replace migration reconciliation or schema verification.
