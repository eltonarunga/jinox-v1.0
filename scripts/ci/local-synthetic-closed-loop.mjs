import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

function readEnv(name) {
  const raw = process.env[name];
  if (!raw) return raw;
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function fail(message, error) {
  const detail = error?.message ? `: ${error.message}` : "";
  throw new Error(`${message}${detail}`);
}

async function createIdentity(admin, role) {
  const email = `${role}-${randomUUID()}@jinox.invalid`;
  const password = `JinoX-local-${randomUUID()}-Aa9!`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { jinox_ci_role: role, fixture: "synthetic-closed-loop" },
  });
  if (error || !data.user?.id) fail(`Could not create disposable ${role} identity`, error);
  return { role, email, password, id: data.user.id };
}

async function signIn(url, anonKey, identity) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: identity.email,
    password: identity.password,
  });
  if (error || data.user?.id !== identity.id) fail(`Could not sign in disposable ${identity.role}`, error);
  return client;
}

function verifyManifestChecksum(dbUrl, releaseId) {
  const sql = `
    select encode(digest(convert_to(manifest::text, 'UTF8'), 'sha256'), 'hex') = manifest_sha256
    from public.dataset_releases
    where id = '${releaseId}'::uuid;
  `;
  const result = spawnSync("psql", [dbUrl, "-v", "ON_ERROR_STOP=1", "-tA", "-c", sql], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Manifest checksum query failed: ${result.stderr || result.stdout}`);
  }
  assert.equal(result.stdout.trim(), "t", "Stored release checksum must match the canonical manifest bytes");
}

const url = readEnv("API_URL");
const anonKey = readEnv("ANON_KEY");
const serviceRoleKey = readEnv("SERVICE_ROLE_KEY");
const dbUrl = readEnv("DB_URL");
assert.ok(url && anonKey && serviceRoleKey && dbUrl, "Local Supabase API_URL, ANON_KEY, SERVICE_ROLE_KEY and DB_URL are required");
assert.match(url, /^https?:\/\//i, "API_URL must be an HTTP or HTTPS URL");

const admin = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const createdUsers = [];
let projectId = null;

try {
  const owner = await createIdentity(admin, "owner");
  const researcher = await createIdentity(admin, "researcher");
  const reviewer = await createIdentity(admin, "reviewer");
  const unrelated = await createIdentity(admin, "unrelated");
  createdUsers.push(owner, researcher, reviewer, unrelated);
  assert.equal(new Set(createdUsers.map((user) => user.id)).size, 4, "Closed-loop identities must be distinct");

  const ownerClient = await signIn(url, anonKey, owner);
  const researcherClient = await signIn(url, anonKey, researcher);
  const reviewerClient = await signIn(url, anonKey, reviewer);
  const unrelatedClient = await signIn(url, anonKey, unrelated);

  const { data: project, error: projectError } = await ownerClient.rpc("create_research_project_with_audit", {
    p_name: "Synthetic closed-loop CI project",
    p_description: "Disposable synthetic fixture. No patient data.",
    p_research_area: "oral_health",
  });
  if (projectError || !project?.id) fail("Owner could not create a research project", projectError);
  projectId = project.id;

  const { error: researcherMemberError } = await ownerClient.from("research_project_members").insert({
    project_id: projectId,
    user_id: researcher.id,
    role: "researcher",
  });
  if (researcherMemberError) fail("Owner could not add the researcher membership", researcherMemberError);

  const { error: reviewerMemberError } = await ownerClient.from("research_project_members").insert({
    project_id: projectId,
    user_id: reviewer.id,
    role: "reviewer",
  });
  if (reviewerMemberError) fail("Owner could not add the reviewer membership", reviewerMemberError);

  const { data: unrelatedProjects, error: unrelatedProjectError } = await unrelatedClient
    .from("research_projects")
    .select("id")
    .eq("id", projectId);
  if (unrelatedProjectError) fail("Unrelated project read should be denied by RLS without leaking an error that confirms existence", unrelatedProjectError);
  assert.equal((unrelatedProjects ?? []).length, 0, "Unrelated users must not read another project's metadata");

  const { data: dataset, error: datasetError } = await ownerClient.rpc("register_research_dataset_with_audit", {
    p_project_id: projectId,
    p_name: "Synthetic structured CI dataset",
    p_description: "Synthetic structured records only",
    p_modality: "clinical_text",
    p_source_type: "synthetic",
    p_consent_basis: "synthetic_data",
    p_license: "synthetic-internal",
    p_record_count: 1,
  });
  if (datasetError || !dataset?.id) fail("Owner could not register a synthetic dataset", datasetError);

  const { data: item, error: itemError } = await ownerClient.rpc("create_synthetic_dataset_item", {
    p_dataset_id: dataset.id,
    p_record_code: "SYN-CI01",
    p_category: "caries",
    p_scenario_code: "SYN-CI-LOOP",
  });
  if (itemError || !item?.id) fail("Owner could not create a synthetic dataset item", itemError);

  const { data: assignedItem, error: assignError } = await ownerClient
    .from("dataset_items")
    .update({ assigned_to: researcher.id })
    .eq("id", item.id)
    .select("id,assigned_to,status")
    .single();
  if (assignError || assignedItem?.assigned_to !== researcher.id) {
    fail("Owner could not assign the synthetic item to the researcher", assignError);
  }

  const { error: researcherReviewError } = await researcherClient.rpc("review_dataset_annotation", {
    p_annotation_id: randomUUID(),
    p_decision: "accepted",
    p_review_notes: "self-review probe",
  });
  assert.ok(researcherReviewError, "A researcher must not be able to review annotations");

  const { data: annotation, error: saveError } = await researcherClient.rpc("save_dataset_annotation", {
    p_dataset_item_id: item.id,
    p_labels: { label: "caries", finding: "Synthetic enamel lesion" },
    p_notes: "Synthetic annotation for CI",
    p_submit: true,
  });
  if (saveError || !annotation?.id) fail("Assigned researcher could not submit an annotation", saveError);

  const { error: selfReviewError } = await researcherClient.rpc("review_dataset_annotation", {
    p_annotation_id: annotation.id,
    p_decision: "accepted",
    p_review_notes: "self review must fail",
  });
  assert.ok(selfReviewError, "An annotator must not review their own submitted work");

  const { data: review, error: reviewError } = await reviewerClient.rpc("review_dataset_annotation", {
    p_annotation_id: annotation.id,
    p_decision: "accepted",
    p_review_notes: "Independent synthetic QA acceptance",
  });
  if (reviewError || review?.decision !== "accepted") fail("Independent reviewer could not accept the annotation", reviewError);

  const { data: itemAfterReview, error: itemReadError } = await ownerClient
    .from("dataset_items")
    .select("id,status,assigned_to,source_kind")
    .eq("id", item.id)
    .single();
  if (itemReadError) fail("Owner could not read the reviewed item", itemReadError);
  assert.equal(itemAfterReview.status, "accepted");
  assert.equal(itemAfterReview.assigned_to, researcher.id);
  assert.equal(itemAfterReview.source_kind, "synthetic_structured");

  const { error: researcherCurateError } = await researcherClient.rpc("curate_dataset_item", {
    p_dataset_item_id: item.id,
    p_decision: "include",
    p_rationale: "researcher must not curate",
  });
  assert.ok(researcherCurateError, "Researchers must not curate dataset items");

  const { data: curation, error: curationError } = await reviewerClient.rpc("curate_dataset_item", {
    p_dataset_item_id: item.id,
    p_decision: "include",
    p_rationale: "Independent QA accepted the synthetic record",
  });
  if (curationError || curation?.decision !== "include") fail("Reviewer could not include the accepted synthetic item", curationError);

  const { error: researcherReleaseError } = await researcherClient.rpc("create_dataset_release", {
    p_dataset_id: dataset.id,
  });
  assert.ok(researcherReleaseError, "Researchers must not create dataset releases");

  const { data: release, error: releaseError } = await ownerClient.rpc("create_dataset_release", {
    p_dataset_id: dataset.id,
  });
  if (releaseError || !release?.id) fail("Owner could not create a synthetic dataset release", releaseError);
  assert.equal(release.record_count, 1);
  assert.match(release.manifest_sha256, /^[a-f0-9]{64}$/);

  const { data: storedRelease, error: storedReleaseError } = await ownerClient
    .from("dataset_releases")
    .select("id,record_count,manifest,manifest_sha256")
    .eq("id", release.id)
    .single();
  if (storedReleaseError) fail("Owner could not download the release manifest", storedReleaseError);
  assert.equal(storedRelease.manifest_sha256, release.manifest_sha256);
  assert.equal(storedRelease.manifest.manifest_version, "jinox-dataset-manifest-v2");
  assert.equal(storedRelease.manifest.records.length, 1);
  assert.equal(storedRelease.manifest.records[0].source_kind, "synthetic_structured");
  assert.equal(storedRelease.manifest.records[0].record.record_code, "SYN-CI01");
  assert.equal(storedRelease.manifest.records[0].label, "caries");
  verifyManifestChecksum(dbUrl, release.id);

  const { data: unrelatedRelease, error: unrelatedReleaseError } = await unrelatedClient
    .from("dataset_releases")
    .select("id")
    .eq("id", release.id);
  if (unrelatedReleaseError) fail("Unrelated release read should fail closed without exposing the manifest", unrelatedReleaseError);
  assert.equal((unrelatedRelease ?? []).length, 0, "Unrelated users must not download another project's release manifest");

  const { data: auditRows, error: auditError } = await ownerClient
    .from("research_audit_logs")
    .select("action,actor_id,resource_id")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });
  if (auditError) fail("Owner could not read project audit events", auditError);
  const actions = (auditRows ?? []).map((row) => row.action);
  for (const required of [
    "project.created",
    "dataset.registered",
    "dataset.synthetic_item_created",
    "dataset_item.curated",
    "dataset.release_created",
  ]) {
    assert.ok(actions.includes(required), `Missing audit event ${required}`);
  }
  assert.equal(
    (auditRows ?? []).filter((row) => row.action === "dataset.release_created").length,
    1,
    "Release creation must write exactly one audit event",
  );

  const { error: directAuditError } = await ownerClient.from("research_audit_logs").insert({
    project_id: projectId,
    actor_id: owner.id,
    action: "forged.event",
    resource_type: "research_project",
    resource_id: projectId,
    details: {},
  });
  assert.ok(directAuditError, "Direct audit-log inserts must be denied");

  process.stdout.write(
    "PASS: disposable local multi-user synthetic closed loop completed assignment, annotation, independent review, curation, release, manifest checksum, isolation and audit checks.\n",
  );
} finally {
  if (projectId) {
    const cleanup = spawnSync(
      "psql",
      [
        dbUrl,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        `set session_replication_role = replica;
         delete from public.dataset_releases where dataset_id in (select id from public.research_datasets where project_id = '${projectId}'::uuid);
         delete from public.dataset_item_curation_events where dataset_item_id in (
           select i.id from public.dataset_items i
           join public.research_datasets d on d.id = i.dataset_id
           where d.project_id = '${projectId}'::uuid
         );
         delete from public.annotation_reviews where annotation_id in (
           select a.id from public.dataset_annotations a
           join public.dataset_items i on i.id = a.dataset_item_id
           join public.research_datasets d on d.id = i.dataset_id
           where d.project_id = '${projectId}'::uuid
         );
         delete from public.dataset_annotations where dataset_item_id in (
           select i.id from public.dataset_items i
           join public.research_datasets d on d.id = i.dataset_id
           where d.project_id = '${projectId}'::uuid
         );
         delete from public.dataset_items where dataset_id in (select id from public.research_datasets where project_id = '${projectId}'::uuid);
         delete from public.research_audit_logs where project_id = '${projectId}'::uuid;
         delete from public.research_datasets where project_id = '${projectId}'::uuid;
         delete from public.research_project_members where project_id = '${projectId}'::uuid;
         delete from public.research_projects where id = '${projectId}'::uuid;`,
      ],
      { encoding: "utf8" },
    );
    if (cleanup.status !== 0) {
      process.stderr.write(`Cleanup warning for disposable project: ${cleanup.stderr || cleanup.stdout}\n`);
    }
  }
  for (const user of createdUsers) {
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) process.stderr.write(`Cleanup warning for disposable identity: ${error.message}\n`);
  }
}
