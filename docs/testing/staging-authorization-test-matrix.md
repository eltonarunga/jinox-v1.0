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
| Experiments and consent metadata | Project members can read experiment metadata; owner and PI can read consent metadata | Unrelated users cannot read either; researcher/reviewer/viewer cannot read restricted consent metadata |
| Audit records | Owner/PI can read project audit logs; trigger-backed project/dataset/experiment/consent inserts and controlled curation/release RPCs append exactly one matching event atomically | Project member, unrelated authenticated user, and anonymous direct INSERT are denied; actor/project/resource mismatches and missing audit events are rejected |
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
| `/api/research/datasets` | POST | Dataset insert requires `research_can_manage_project` (owner/PI); audit insert policy also permits authenticated project members with their own `actor_id` | Owner and PI should succeed through the atomic RPC; researcher, reviewer, viewer and unrelated user denied by dataset insert policy; direct audit insert is a separate unresolved gap |
| `/api/research/experiments` | GET | `research_experiments_read_member` permits all project members; later owner `FOR ALL` policy is permissive and does not narrow it | Owner, PI, researcher, reviewer and viewer can read own-project experiment metadata; unrelated user denied |
| `/api/research/experiments` | POST | `research_experiments_create_manager` permits owner/PI; later owner `FOR ALL` policy does not narrow the earlier manager policy; audit insert permits project members | Owner and PI succeed; researcher, reviewer and viewer denied; verify denied RPCs leave no partial experiment or audit row |
| `/api/research/governance/consents` | GET | `research_consents_read_manager` permits owner/PI; later owner `FOR ALL` policy does not narrow the earlier manager policy | Owner and PI can read; researcher, reviewer, viewer and unrelated user denied |
| `/api/research/governance/consents` | POST | `research_consents_create_manager` permits owner/PI; later owner `FOR ALL` policy does not narrow the earlier manager policy; audit insert permits project members | Owner and PI succeed; researcher, reviewer and viewer denied; verify denied RPCs leave no partial consent or audit row |

Global profile `admin` is not a project membership role. Global administration of profiles and the separate global asset-review workflow must not implicitly grant access to project datasets, experiments, consents, clinical assets or private storage objects.

## Role-policy alignment note

The complete tracked migration chain must be evaluated as a set because PostgreSQL permissive RLS policies are OR-combined. `20261026_secure_research_mvp.sql` creates `research_experiments_read_member` and owner/PI manager policies for experiment creation, consent access, and audit insertion. `20261027000000_research_workspace.sql` adds owner-scoped `FOR ALL` policies but does not drop those earlier policies, so it does not narrow their effective access. `20261028205400_annotation_assignment_access.sql` defines the project role helpers used by the earlier policies. The current source therefore supports PI dataset registration, experiment create/read, and consent create/read through the manager policies, while all project members can read experiment metadata. This is source-chain analysis only; deployed migration history and effective remote policies remain unverified.

**Audit integrity gap:** `research_audit_insert_actor` allows authenticated project members to insert self-attributed rows and also allows unscoped rows under the tracked nullable-project schema. The later owner policy does not narrow this because permissive policies are OR-combined. This remains a source-chain finding; deployed schema and policy state are unverified. The direct-insert probes are disabled by default. They require an explicitly reconciled audit schema plus a disposable/resettable staging database because a policy regression could commit a forged row. The probes use an existing dataset ID for `resource_id` and a non-null project ID so the result is not confused with UUID/text coercion or nullability constraints. They do not test null-project insertion until the deployed column nullability is known. Do not run them against reusable staging or production. Do not change RLS until the audit-writer architecture and required permission model are explicitly approved.

The owner-membership invariant test is gated behind `JINOX_TEST_OWNER_GUARD_ENABLED=1`; it must remain skipped until a reviewed trigger migration has been applied to disposable staging. No SQL migration has been committed to install the trigger; generate it with `supabase migration new` after reconciling the deployed schema and migration history.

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


## Proposed audit-trigger verification

The preferred remediation design is a narrowly scoped AFTER INSERT trigger for `research_projects`, `research_datasets`, `research_experiments`, and `research_consents`. It derives the actor from `auth.uid()`, verifies it matches the row's owner/creator field, and writes a fixed event with an allowlisted metadata payload. The four SECURITY INVOKER RPCs must stop writing their own audit rows to prevent duplicates. The curation and release SECURITY DEFINER writers remain separately reviewed and tested. This is a proposal only; no migration has been generated or applied. The exact-event assertion now counts every audit row for the resource before validating the sole row's fields. Direct-insert denial probes are opt-in and disposable-staging-only.
