import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const baseRequired = [
  "JINOX_TEST_SUPABASE_URL",
  "JINOX_TEST_SUPABASE_ANON_KEY",
  "JINOX_TEST_PROJECT_ID",
  "JINOX_TEST_DATASET_ID",
  "JINOX_TEST_OWNER_TOKEN",
  "JINOX_TEST_RESEARCHER_TOKEN",
  "JINOX_TEST_REVIEWER_TOKEN",
  "JINOX_TEST_VIEWER_TOKEN",
  "JINOX_TEST_UNRELATED_TOKEN",
];
const missingBase = baseRequired.filter((key) => !env[key]);
const baseEnabled = missingBase.length === 0;

function clientFor(token) {
  return createClient(env.JINOX_TEST_SUPABASE_URL, env.JINOX_TEST_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function visibleRow(token, table, idColumn, id) {
  const { data, error } = await clientFor(token).from(table).select(idColumn).eq(idColumn, id);
  assert.equal(error, null, `Unexpected query error for ${table}: ${error?.message}`);
  return data?.length === 1;
}

const baseTest = baseEnabled ? test : test.skip;

baseTest("owner can read the configured project and dataset", async () => {
  assert.equal(await visibleRow(env.JINOX_TEST_OWNER_TOKEN, "research_projects", "id", env.JINOX_TEST_PROJECT_ID), true);
  assert.equal(await visibleRow(env.JINOX_TEST_OWNER_TOKEN, "research_datasets", "id", env.JINOX_TEST_DATASET_ID), true);
});

baseTest("researcher, reviewer and viewer can read project and dataset metadata", async () => {
  for (const role of ["RESEARCHER", "REVIEWER", "VIEWER"]) {
    const token = env[`JINOX_TEST_${role}_TOKEN`];
    assert.equal(await visibleRow(token, "research_projects", "id", env.JINOX_TEST_PROJECT_ID), true, `${role} cannot read project`);
    assert.equal(await visibleRow(token, "research_datasets", "id", env.JINOX_TEST_DATASET_ID), true, `${role} cannot read dataset metadata`);
  }
});

baseTest("unrelated user cannot read project or dataset metadata", async () => {
  assert.equal(await visibleRow(env.JINOX_TEST_UNRELATED_TOKEN, "research_projects", "id", env.JINOX_TEST_PROJECT_ID), false);
  assert.equal(await visibleRow(env.JINOX_TEST_UNRELATED_TOKEN, "research_datasets", "id", env.JINOX_TEST_DATASET_ID), false);
});

test("global administrator does not inherit research-project membership", {
  skip: !env.JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN ? "Set the dedicated global-admin staging token." : false,
}, async () => {
  const admin = clientFor(env.JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN);
  const { data: auth, error: authError } = await admin.auth.getUser();
  assert.equal(authError, null);
  assert.ok(auth.user?.id);
  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("role").eq("id", auth.user.id).single();
  assert.equal(profileError, null);
  assert.equal(profile.role, "admin", "The fixture must be a global administrator");
  assert.equal(await visibleRow(env.JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN, "research_projects", "id", env.JINOX_TEST_PROJECT_ID), false,
    "Global admin must not bypass project membership for research data");
});


const membershipAdminEnabled = baseEnabled && Boolean(env.JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN);
test("principal investigators cannot promote themselves or manage project membership", {
  skip: !membershipAdminEnabled ? "Set the staging-only principal-investigator token and base authorization fixtures." : false,
}, async () => {
  const principalInvestigator = clientFor(env.JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN);
  const viewer = clientFor(env.JINOX_TEST_VIEWER_TOKEN);
  const unrelated = clientFor(env.JINOX_TEST_UNRELATED_TOKEN);
  const [
    { data: piAuth, error: piAuthError },
    { data: viewerAuth, error: viewerAuthError },
    { data: unrelatedAuth, error: unrelatedAuthError },
  ] = await Promise.all([
    principalInvestigator.auth.getUser(),
    viewer.auth.getUser(),
    unrelated.auth.getUser(),
  ]);
  assert.equal(piAuthError, null);
  assert.equal(viewerAuthError, null);
  assert.equal(unrelatedAuthError, null);
  assert.ok(piAuth.user?.id);
  assert.ok(viewerAuth.user?.id);
  assert.ok(unrelatedAuth.user?.id);

  const membershipQuery = () => principalInvestigator.from("research_project_members")
    .select("role")
    .eq("project_id", env.JINOX_TEST_PROJECT_ID)
    .eq("user_id", piAuth.user.id)
    .single();
  const { data: membership, error: membershipError } = await membershipQuery();
  assert.equal(membershipError, null);
  assert.equal(membership.role, "principal_investigator");

  const { error: promotionError } = await principalInvestigator.from("research_project_members")
    .update({ role: "owner" })
    .eq("project_id", env.JINOX_TEST_PROJECT_ID)
    .eq("user_id", piAuth.user.id);
  if (!promotionError) {
    await principalInvestigator.from("research_project_members")
      .update({ role: "principal_investigator" })
      .eq("project_id", env.JINOX_TEST_PROJECT_ID)
      .eq("user_id", piAuth.user.id);
  }
  assert.ok(promotionError, "A principal investigator must not promote their own membership to owner");

  const { data: afterPromotion, error: afterPromotionError } = await membershipQuery();
  assert.equal(afterPromotionError, null);
  assert.equal(afterPromotion.role, "principal_investigator");

  const { error: addMemberError } = await principalInvestigator.from("research_project_members")
    .insert({
      project_id: env.JINOX_TEST_PROJECT_ID,
      user_id: unrelatedAuth.user.id,
      role: "reviewer",
    });
  if (!addMemberError) {
    await principalInvestigator.from("research_project_members")
      .delete()
      .eq("project_id", env.JINOX_TEST_PROJECT_ID)
      .eq("user_id", unrelatedAuth.user.id);
  }
  assert.ok(addMemberError, "A principal investigator must not add project members");

  const { error: removeMemberError } = await principalInvestigator.from("research_project_members")
    .delete()
    .eq("project_id", env.JINOX_TEST_PROJECT_ID)
    .eq("user_id", viewerAuth.user.id);
  if (!removeMemberError) {
    await principalInvestigator.from("research_project_members")
      .insert({
        project_id: env.JINOX_TEST_PROJECT_ID,
        user_id: viewerAuth.user.id,
        role: "viewer",
      });
  }
  assert.ok(removeMemberError, "A principal investigator must not remove project members");
});

const itemVars = ["JINOX_TEST_ASSIGNED_ITEM_ID"];
const itemEnabled = baseEnabled && itemVars.every((key) => Boolean(env[key]));
test("assignment access: assigned researcher, reviewer and manager can inspect the item, viewer cannot", {
  skip: !itemEnabled ? `Set staging-only variables: ${[...missingBase, ...itemVars.filter((key) => !env[key])].join(", ")}` : false,
}, async () => {
  const id = env.JINOX_TEST_ASSIGNED_ITEM_ID;
  assert.equal(await visibleRow(env.JINOX_TEST_OWNER_TOKEN, "dataset_items", "id", id), true);
  assert.equal(await visibleRow(env.JINOX_TEST_RESEARCHER_TOKEN, "dataset_items", "id", id), true);
  assert.equal(await visibleRow(env.JINOX_TEST_REVIEWER_TOKEN, "dataset_items", "id", id), true);
  assert.equal(await visibleRow(env.JINOX_TEST_VIEWER_TOKEN, "dataset_items", "id", id), false);
  assert.equal(await visibleRow(env.JINOX_TEST_UNRELATED_TOKEN, "dataset_items", "id", id), false);
});


const assetEnabled = itemEnabled && Boolean(env.JINOX_TEST_ASSIGNED_ASSET_ID);
test("assigned researcher, reviewer and owner can read an approved dataset asset and its private object", {
  skip: !assetEnabled ? "Set staging-only JINOX_TEST_ASSIGNED_ASSET_ID and the base authorization fixtures." : false,
}, async () => {
  const assetId = env.JINOX_TEST_ASSIGNED_ASSET_ID;
  for (const token of [env.JINOX_TEST_OWNER_TOKEN, env.JINOX_TEST_RESEARCHER_TOKEN, env.JINOX_TEST_REVIEWER_TOKEN]) {
    const client = clientFor(token);
    const { data: asset, error } = await client.from("clinical_assets")
      .select("id,status,storage_path").eq("id", assetId).single();
    assert.equal(error, null, `Authorized project collaborator cannot read asset metadata: ${error?.message}`);
    assert.equal(asset.status, "approved", "Only approved assets should be exposed to project collaborators");
    const { data: signed, error: storageError } = await client.storage
      .from("jinox-clinical-assets").createSignedUrl(asset.storage_path, 60);
    assert.equal(storageError, null, `Authorized project collaborator cannot read the private object: ${storageError?.message}`);
    assert.ok(signed?.signedUrl);
  }
  for (const token of [env.JINOX_TEST_VIEWER_TOKEN, env.JINOX_TEST_UNRELATED_TOKEN]) {
    const { data, error } = await clientFor(token).from("clinical_assets")
      .select("id").eq("id", assetId);
    assert.equal(error, null);
    assert.equal(data?.length ?? 0, 0, "Viewer or unrelated user must not read assigned asset metadata");
  }
});


const pendingAssetEnabled = baseEnabled && Boolean(env.JINOX_TEST_PENDING_ASSET_ID);
test("asset owners cannot self-approve or rewrite uploaded asset metadata", {
  skip: !pendingAssetEnabled ? `Set staging-only variables: ${[...missingBase, ...(!env.JINOX_TEST_PENDING_ASSET_ID ? ["JINOX_TEST_PENDING_ASSET_ID"] : [])].join(", ")}` : false,
}, async () => {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const { data: asset, error: readError } = await owner.from("clinical_assets")
    .select("id,case_id,owner_id,status,modality,content_type,byte_size")
    .eq("id", env.JINOX_TEST_PENDING_ASSET_ID).single();
  assert.equal(readError, null, `Owner fixture asset must be readable: ${readError?.message}`);
  assert.equal(asset.status, "pending_review");

  const { error: approvalError } = await owner.from("clinical_assets")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", asset.id);
  assert.ok(approvalError, "Authenticated asset owner must not be able to approve an upload");

  const { data: afterUpdate, error: verifyError } = await owner.from("clinical_assets")
    .select("status").eq("id", asset.id).single();
  assert.equal(verifyError, null);
  assert.equal(afterUpdate.status, "pending_review");

  const { data: authData, error: authError } = await owner.auth.getUser();
  assert.equal(authError, null);
  assert.ok(authData.user?.id);

  const fakeName = `${asset.modality}-2026-11-04-abcdef12.jpg`;
  const { error: insertError } = await owner.from("clinical_assets").insert({
    case_id: asset.case_id,
    owner_id: authData.user.id,
    modality: asset.modality,
    original_filename: fakeName,
    content_type: asset.content_type,
    byte_size: asset.byte_size,
    storage_path: `${authData.user.id}/${asset.case_id}/00000000-0000-4000-8000-000000000000-${fakeName}`,
    status: "approved",
    metadata: { filename_redacted: true, client_extension: ".jpg" },
  });
  assert.ok(insertError, "Authenticated uploader must not create an already-approved asset");
});

const annotationVars = ["JINOX_TEST_SUBMITTED_ANNOTATION_ID", "JINOX_TEST_DRAFT_ANNOTATION_ID"];
const annotationEnabled = baseEnabled && annotationVars.every((key) => Boolean(env[key]));
test("reviewers can read submitted annotations but not drafts; owners can inspect both", {
  skip: !annotationEnabled ? `Set staging-only variables: ${[...missingBase, ...annotationVars.filter((key) => !env[key])].join(", ")}` : false,
}, async () => {
  const submitted = env.JINOX_TEST_SUBMITTED_ANNOTATION_ID;
  const draft = env.JINOX_TEST_DRAFT_ANNOTATION_ID;
  assert.equal(await visibleRow(env.JINOX_TEST_REVIEWER_TOKEN, "dataset_annotations", "id", submitted), true);
  assert.equal(await visibleRow(env.JINOX_TEST_REVIEWER_TOKEN, "dataset_annotations", "id", draft), false);
  assert.equal(await visibleRow(env.JINOX_TEST_OWNER_TOKEN, "dataset_annotations", "id", submitted), true);
  assert.equal(await visibleRow(env.JINOX_TEST_OWNER_TOKEN, "dataset_annotations", "id", draft), true);
  assert.equal(await visibleRow(env.JINOX_TEST_VIEWER_TOKEN, "dataset_annotations", "id", submitted), false);
  assert.equal(await visibleRow(env.JINOX_TEST_UNRELATED_TOKEN, "dataset_annotations", "id", submitted), false);
});

test("annotator cannot review their own submitted annotation", {
  skip: !annotationEnabled ? `Set staging-only variables: ${[...missingBase, ...annotationVars.filter((key) => !env[key])].join(", ")}` : false,
}, async () => {
  const researcher = clientFor(env.JINOX_TEST_RESEARCHER_TOKEN);
  const annotationId = env.JINOX_TEST_SUBMITTED_ANNOTATION_ID;
  const { data: annotation, error: readError } = await researcher
    .from("dataset_annotations")
    .select("annotator_id")
    .eq("id", annotationId)
    .single();
  assert.equal(readError, null, "Researcher test user must be able to read their own submitted annotation");
  const { error } = await researcher.from("annotation_reviews").insert({
    annotation_id: annotationId,
    reviewer_id: annotation.annotator_id,
    decision: "accepted",
    review_notes: "Automated negative test; should be rejected by RLS.",
  });
  assert.ok(error, "RLS should reject self-review");
  const { error: rpcError } = await researcher.rpc("review_dataset_annotation", {
    p_annotation_id: annotationId,
    p_decision: "accepted",
    p_review_notes: "Automated negative test; should be rejected by the RPC.",
  });
  assert.ok(rpcError, "The review RPC must reject an annotator reviewing their own submission");
});

if (!baseEnabled) {
  test("base integration prerequisites", { skip: `Set staging-only variables: ${missingBase.join(", ")}` }, () => {});
}


const reviewVars = [
  "JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN",
  "JINOX_TEST_ASSET_REVIEW_NON_ADMIN_TOKEN",
  "JINOX_TEST_ASSET_REVIEW_OWNER_TOKEN",
  "JINOX_TEST_ASSET_REVIEW_ADMIN_SELF_OWNED_ID",
  "JINOX_TEST_ASSET_REVIEW_APPROVE_ID",
  "JINOX_TEST_ASSET_REVIEW_REJECT_ID",
  "JINOX_TEST_ASSET_REVIEW_QUARANTINE_ID",
  "JINOX_TEST_ASSET_REVIEW_CONCURRENT_ID",
];
const missingReview = reviewVars.filter((key) => !env[key]);
const reviewEnabled = baseEnabled && missingReview.length === 0;

test("only a non-owner global admin can make audited asset review decisions", {
  skip: !reviewEnabled ? `Set staging-only variables: ${[...missingBase, ...missingReview].join(", ")}` : false,
}, async () => {
  const admin = clientFor(env.JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN);
  const nonAdmin = clientFor(env.JINOX_TEST_ASSET_REVIEW_NON_ADMIN_TOKEN);
  const owner = clientFor(env.JINOX_TEST_ASSET_REVIEW_OWNER_TOKEN);

  const { data: adminUser, error: adminAuthError } = await admin.auth.getUser();
  assert.equal(adminAuthError, null);
  assert.ok(adminUser.user?.id);

  const { error: adminSelfReview } = await admin.rpc("review_clinical_asset", {
    p_asset_id: env.JINOX_TEST_ASSET_REVIEW_ADMIN_SELF_OWNED_ID,
    p_decision: "approve",
    p_reason: "Administrator self-review must fail.",
  });
  assert.ok(adminSelfReview, "An administrator must not review their own uploaded asset");

  const { error: nonAdminAttempt } = await nonAdmin.rpc("review_clinical_asset", {
    p_asset_id: env.JINOX_TEST_ASSET_REVIEW_APPROVE_ID,
    p_decision: "approve",
    p_reason: "Non-admin review must fail.",
  });
  assert.ok(nonAdminAttempt, "Non-admin users must not review assets");

  const { error: ownerUpdate } = await owner.from("clinical_assets")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", env.JINOX_TEST_ASSET_REVIEW_APPROVE_ID);
  assert.ok(ownerUpdate, "Uploader must not directly update asset review state");

  for (const [decision, fixture] of [
    ["approve", env.JINOX_TEST_ASSET_REVIEW_APPROVE_ID],
    ["reject", env.JINOX_TEST_ASSET_REVIEW_REJECT_ID],
    ["quarantine", env.JINOX_TEST_ASSET_REVIEW_QUARANTINE_ID],
  ]) {
    const reason = decision === "approve" ? "Staging approval fixture." : `Staging ${decision} fixture rationale.`;
    const { data, error } = await admin.rpc("review_clinical_asset", {
      p_asset_id: fixture,
      p_decision: decision,
      p_reason: reason,
    });
    assert.equal(error, null, `Admin ${decision} failed: ${error?.message}`);
    assert.equal(data.decision, decision);

    const expectedStatus = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "quarantined";
    const { data: asset, error: assetError } = await admin.from("clinical_assets")
      .select("status,reviewed_at,validation_notes").eq("id", fixture).single();
    assert.equal(assetError, null);
    assert.equal(asset.status, expectedStatus);
    assert.ok(asset.reviewed_at);
    assert.equal(asset.validation_notes, reason);

    const { data: audit, error: auditError } = await admin.from("clinical_asset_reviews")
      .select("asset_id,reviewer_id,decision,reason,previous_status,new_status")
      .eq("asset_id", fixture).single();
    assert.equal(auditError, null);
    assert.equal(audit.reviewer_id, adminUser.user.id);
    assert.equal(audit.previous_status, "pending_review");
    assert.equal(audit.new_status, expectedStatus);
    assert.equal(audit.reason, reason);
  }

  const { data: ownerAudit, error: ownerAuditError } = await owner.from("clinical_asset_reviews")
    .select("id").eq("asset_id", env.JINOX_TEST_ASSET_REVIEW_APPROVE_ID);
  assert.equal(ownerAuditError, null);
  assert.equal(ownerAudit?.length ?? 0, 0, "Non-admin uploader must not read global asset review history");

  const { error: forgedAuditInsert } = await admin.from("clinical_asset_reviews").insert({
    asset_id: env.JINOX_TEST_ASSET_REVIEW_APPROVE_ID,
    reviewer_id: adminUser.user.id,
    decision: "approve",
    reason: "Forged audit record.",
    previous_status: "pending_review",
    new_status: "approved",
    transaction_id: 1,
  });
  assert.ok(forgedAuditInsert, "Authenticated admins must not insert audit rows directly");

  const { error: auditTamper } = await admin.from("clinical_asset_reviews")
    .update({ reason: "Tampered audit record." })
    .eq("asset_id", env.JINOX_TEST_ASSET_REVIEW_APPROVE_ID);
  assert.ok(auditTamper, "Review history must not be mutable by authenticated admins");
});

test("concurrent review attempts produce exactly one decision and one audit row", {
  skip: !reviewEnabled ? `Set staging-only variables: ${missingReview.join(", ")}` : false,
}, async () => {
  const admin = clientFor(env.JINOX_TEST_ASSET_REVIEW_ADMIN_TOKEN);
  const assetId = env.JINOX_TEST_ASSET_REVIEW_CONCURRENT_ID;
  const results = await Promise.all([
    admin.rpc("review_clinical_asset", {
      p_asset_id: assetId,
      p_decision: "approve",
      p_reason: "Concurrent staging test A.",
    }),
    admin.rpc("review_clinical_asset", {
      p_asset_id: assetId,
      p_decision: "quarantine",
      p_reason: "Concurrent staging test B.",
    }),
  ]);
  assert.equal(results.filter((result) => !result.error).length, 1);
  assert.equal(results.filter((result) => result.error).length, 1);

  const { data: audit, error } = await admin.from("clinical_asset_reviews")
    .select("id,decision,new_status").eq("asset_id", assetId);
  assert.equal(error, null);
  assert.equal(audit?.length, 1, "Only one final review record should exist for the asset");
  const { data: asset, error: assetError } = await admin.from("clinical_assets")
    .select("status").eq("id", assetId).single();
  assert.equal(assetError, null);
  assert.equal(asset.status, audit[0].new_status);
});


const curationVars = [
  "JINOX_TEST_CURATION_DATASET_ID",
  "JINOX_TEST_CURATION_ELIGIBLE_ITEM_ID",
  "JINOX_TEST_CURATION_INELIGIBLE_ITEM_ID",
  "JINOX_TEST_CURATION_OWNER_TOKEN",
  "JINOX_TEST_CURATION_REVIEWER_TOKEN",
  "JINOX_TEST_CURATION_RESEARCHER_TOKEN",
  "JINOX_TEST_CURATION_UNRELATED_TOKEN",
];
const missingCuration = curationVars.filter((key) => !env[key]);
const curationEnabled = baseEnabled && missingCuration.length === 0;

test("curation is role-gated, eligibility-checked and append-only; release manifests are immutable", {
  skip: !curationEnabled ? `Set staging-only variables: ${[...missingBase, ...missingCuration].join(", ")}` : false,
}, async () => {
  const owner = clientFor(env.JINOX_TEST_CURATION_OWNER_TOKEN);
  const reviewer = clientFor(env.JINOX_TEST_CURATION_REVIEWER_TOKEN);
  const researcher = clientFor(env.JINOX_TEST_CURATION_RESEARCHER_TOKEN);
  const unrelated = clientFor(env.JINOX_TEST_CURATION_UNRELATED_TOKEN);
  const eligibleItemId = env.JINOX_TEST_CURATION_ELIGIBLE_ITEM_ID;
  const ineligibleItemId = env.JINOX_TEST_CURATION_INELIGIBLE_ITEM_ID;

  // Project managers previously had a direct-insert RLS policy on annotation_reviews.
  // Confirm that the migration removes this path and requires the atomic review RPC.
  const { data: eligibleAnnotations, error: annotationLookupError } = await owner
    .from("dataset_annotations")
    .select("id,annotator_id")
    .eq("dataset_item_id", eligibleItemId)
    .eq("status", "submitted")
    .limit(1);
  assert.equal(annotationLookupError, null);
  assert.equal(eligibleAnnotations?.length, 1, "Eligible item fixture must have one submitted annotation");
  const { data: ownerAuth, error: ownerAuthError } = await owner.auth.getUser();
  assert.equal(ownerAuthError, null);
  assert.ok(ownerAuth.user?.id);
  assert.notEqual(ownerAuth.user.id, eligibleAnnotations[0].annotator_id,
    "The eligible annotation must belong to a different user for this direct-write test");
  const { error: directReviewInsert } = await owner.from("annotation_reviews").insert({
    annotation_id: eligibleAnnotations[0].id,
    reviewer_id: ownerAuth.user.id,
    decision: "accepted",
    review_notes: "Staging negative test: direct manager insert must be denied.",
  });
  assert.ok(directReviewInsert, "Project managers must not manufacture QA decisions through direct table inserts");

  // Item acceptance is a workflow outcome, not a manager-editable field.
  // The only authorized acceptance path is the atomic review RPC.
  const { error: directStatusUpdate } = await owner.from("dataset_items")
    .update({ status: "rejected" })
    .eq("id", eligibleItemId);
  assert.ok(directStatusUpdate, "Project managers must not directly change dataset item workflow status");
  const { data: itemAfterDirectUpdate, error: itemReadError } = await owner.from("dataset_items")
    .select("status").eq("id", eligibleItemId).single();
  assert.equal(itemReadError, null);
  assert.equal(itemAfterDirectUpdate.status, "accepted",
    "A denied direct status update must leave the independently reviewed item accepted");

  const { data: curation, error: curateError } = await reviewer.rpc("curate_dataset_item", {
    p_dataset_item_id: eligibleItemId,
    p_decision: "include",
    p_rationale: "Staging eligibility fixture.",
  });
  assert.equal(curateError, null, `Authorized reviewer could not curate eligible item: ${curateError?.message}`);
  assert.equal(curation.decision, "include");

  const { error: researcherAttempt } = await researcher.rpc("curate_dataset_item", {
    p_dataset_item_id: eligibleItemId,
    p_decision: "exclude",
    p_rationale: "Researcher must not curate.",
  });
  assert.ok(researcherAttempt, "Researchers must not make curation decisions");

  const { error: unrelatedAttempt } = await unrelated.rpc("curate_dataset_item", {
    p_dataset_item_id: eligibleItemId,
    p_decision: "exclude",
    p_rationale: "Unrelated user must not curate.",
  });
  assert.ok(unrelatedAttempt, "Unrelated users must not curate project items");

  const { error: ineligibleAttempt } = await reviewer.rpc("curate_dataset_item", {
    p_dataset_item_id: ineligibleItemId,
    p_decision: "include",
    p_rationale: "Ineligible staging fixture.",
  });
  assert.ok(ineligibleAttempt, "Items without accepted QA, approved assets, consent and checksums must not be included");

  const { error: releaseReviewerAttempt } = await reviewer.rpc("create_dataset_release", {
    p_dataset_id: env.JINOX_TEST_CURATION_DATASET_ID,
  });
  assert.ok(releaseReviewerAttempt, "Only project managers may create releases");

  const { data: release, error: releaseError } = await owner.rpc("create_dataset_release", {
    p_dataset_id: env.JINOX_TEST_CURATION_DATASET_ID,
  });
  assert.equal(releaseError, null, `Project manager could not create eligible release: ${releaseError?.message}`);
  assert.ok(release.manifest_sha256);
  assert.ok(release.record_count > 0);

  const { data: manifestRow, error: manifestError } = await owner.from("dataset_releases")
    .select("id,record_count,manifest,manifest_sha256")
    .eq("id", release.id).single();
  assert.equal(manifestError, null);
  assert.equal(manifestRow.record_count, manifestRow.manifest.records.length);
  assert.ok(manifestRow.manifest.records.some((record) => record.dataset_item_id === eligibleItemId));
  assert.equal(manifestRow.manifest_sha256, release.manifest_sha256);

  const { error: releaseUpdate } = await owner.from("dataset_releases")
    .update({ record_count: 999 }).eq("id", release.id);
  assert.ok(releaseUpdate, "Release manifests must not be mutable");

  const { error: releaseDelete } = await owner.from("dataset_releases")
    .delete().eq("id", release.id);
  assert.ok(releaseDelete, "Release manifests must not be deletable by authenticated clients");

  const { error: curationUpdate } = await owner.from("dataset_item_curation_events")
    .update({ rationale: "Tampered." }).eq("id", curation.id);
  assert.ok(curationUpdate, "Curation history must not be mutable");

  const { error: curationDelete } = await owner.from("dataset_item_curation_events")
    .delete().eq("id", curation.id);
  assert.ok(curationDelete, "Curation history must not be deletable by authenticated clients");
});




const piManagementProject = env.JINOX_TEST_PI_MANAGEMENT_PROJECT_ID;
const piManagementDataset = env.JINOX_TEST_PI_MANAGEMENT_DATASET_ID;
const piManagementEnabled = baseEnabled
  && Boolean(env.JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN)
  && Boolean(piManagementProject)
  && Boolean(piManagementDataset);

async function assertPiFixture() {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const pi = clientFor(env.JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN);
  const [{ data: ownerAuth, error: ownerAuthError }, { data: piAuth, error: piAuthError }] =
    await Promise.all([owner.auth.getUser(), pi.auth.getUser()]);
  assert.equal(ownerAuthError, null);
  assert.equal(piAuthError, null);
  assert.ok(ownerAuth.user?.id);
  assert.ok(piAuth.user?.id);
  assert.notEqual(ownerAuth.user.id, piAuth.user.id, "Owner and PI fixtures must be distinct identities");

  const { data: project, error: projectError } = await pi.from("research_projects")
    .select("id,owner_id").eq("id", piManagementProject).single();
  assert.equal(projectError, null, "PI must be able to read their own project metadata");
  assert.equal(project.owner_id, ownerAuth.user.id, "Dedicated PI fixture project must belong to the owner test identity");
  assert.notEqual(project.owner_id, piAuth.user.id, "PI fixture must not accidentally be owned by the PI");

  const expectedMemberships = [];
  for (const [token, expectedRole] of [
    [env.JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN, "principal_investigator"],
    [env.JINOX_TEST_RESEARCHER_TOKEN, "researcher"],
    [env.JINOX_TEST_REVIEWER_TOKEN, "reviewer"],
    [env.JINOX_TEST_VIEWER_TOKEN, "viewer"],
  ]) {
    const { data: roleUser, error: roleAuthError } = await clientFor(token).auth.getUser();
    assert.equal(roleAuthError, null);
    assert.ok(roleUser.user?.id);
    expectedMemberships.push([roleUser.user.id, expectedRole]);
  }
  for (const [userId, expectedRole] of expectedMemberships) {
    const { data: membership, error: membershipError } = await pi.from("research_project_members")
      .select("role").eq("project_id", piManagementProject).eq("user_id", userId).single();
    assert.equal(membershipError, null, `Staging fixture user ${userId} must be a project member`);
    assert.equal(membership.role, expectedRole, `Staging fixture user ${userId} must have role ${expectedRole}`);
  }

  const { data: dataset, error: datasetError } = await pi.from("research_datasets")
    .select("id,project_id").eq("id", piManagementDataset).single();
  assert.equal(datasetError, null);
  assert.equal(dataset.project_id, piManagementProject, "PI fixture dataset must belong to the PI fixture project");
  return { owner, pi };
}

test("principal investigator can read project experiment and consent metadata", {
  skip: !piManagementEnabled ? "Set the dedicated staging PI project/dataset IDs and base authorization fixtures." : false,
}, async () => {
  const { owner, pi } = await assertPiFixture();
  const suffix = Date.now().toString();
  const { data: experiment, error: experimentCreateError } = await owner.rpc("create_research_experiment_with_audit", {
    p_project_id: piManagementProject, p_dataset_id: piManagementDataset,
    p_name: `PI read fixture ${suffix}`, p_hypothesis: "Synthetic authorization test only.",
    p_method: "Synthetic staging fixture.", p_model_version: null, p_status: "planned",
    p_metrics: {}, p_notes: "No patient data.",
  });
  assert.equal(experimentCreateError, null, `Owner could not create PI read fixture: ${experimentCreateError?.message}`);
  const { data: consent, error: consentCreateError } = await owner.rpc("record_research_consent_with_audit", {
    p_project_id: piManagementProject, p_participant_code: `synpi_${suffix}`,
    p_consent_status: "pending", p_consent_version: "staging-synthetic-v1",
    p_language: "en", p_consented_at: null, p_withdrawn_at: null,
  });
  assert.equal(consentCreateError, null, `Owner could not create PI read fixture: ${consentCreateError?.message}`);

  const { data: visibleExperiment, error: experimentReadError } = await pi.from("research_experiments")
    .select("id").eq("id", experiment.id).maybeSingle();
  assert.equal(experimentReadError, null);
  assert.equal(visibleExperiment?.id, experiment.id, "PI should read experiments in a managed project");
  const { data: visibleConsent, error: consentReadError } = await pi.from("research_consents")
    .select("id").eq("id", consent.id).maybeSingle();
  assert.equal(consentReadError, null);
  assert.equal(visibleConsent?.id, consent.id, "PI should read consent metadata in a managed project");
});

test("governed project, dataset, experiment and consent inserts create exactly one audit event", {
  skip: !piManagementEnabled ? "Set the dedicated staging PI project/dataset IDs and base authorization fixtures." : false,
}, async () => {
  const { owner, pi } = await assertPiFixture();
  const [{ data: ownerAuth, error: ownerAuthError }, { data: piAuth, error: piAuthError }] =
    await Promise.all([owner.auth.getUser(), pi.auth.getUser()]);
  assert.equal(ownerAuthError, null);
  assert.equal(piAuthError, null);
  assert.ok(ownerAuth.user?.id);
  assert.ok(piAuth.user?.id);

  async function assertOneAuditEvent({ projectId, actorId, action, resourceType, resourceId }) {
    // Count all rows visible to the project owner for this resource within the
    // expected project. RLS intentionally hides rows from other projects or with
    // a NULL project_id, so this assertion is scoped to the authorized project.
    const { data, error } = await owner.from("research_audit_logs")
      .select("id,actor_id,project_id,action,resource_type,resource_id")
      .eq("project_id", projectId)
      .eq("resource_id", resourceId);
    assert.equal(error, null, `Owner could not verify ${action} audit event: ${error?.message}`);
    assert.equal(data?.length, 1, `Expected exactly one visible audit row in project ${projectId} for resource ${resourceId}`);
    assert.equal(data[0].actor_id, actorId);
    assert.equal(data[0].project_id, projectId);
    assert.equal(data[0].action, action);
    assert.equal(data[0].resource_type, resourceType);
    assert.equal(data[0].resource_id, resourceId);
  }

  const suffix = `audit_${Date.now()}_${ownerAuth.user.id.slice(0, 8)}`;
  const { data: project, error: projectError } = await owner.rpc("create_research_project_with_audit", {
    p_name: `Synthetic audit project ${suffix}`,
    p_description: "Synthetic staging fixture; no patient data.",
    p_research_area: "oral_health",
  });
  assert.equal(projectError, null, `Owner project creation failed: ${projectError?.message}`);
  assert.ok(project?.id);
  assert.equal(project.owner_id, ownerAuth.user.id);
  await assertOneAuditEvent({
    projectId: project.id, actorId: ownerAuth.user.id,
    action: "project.created", resourceType: "research_project", resourceId: project.id,
  });

  const { data: dataset, error: datasetError } = await pi.rpc("register_research_dataset_with_audit", {
    p_project_id: piManagementProject,
    p_name: `Synthetic audit dataset ${suffix}`,
    p_description: "Synthetic staging fixture; no patient data.",
    p_modality: "other",
    p_source_type: "synthetic",
    p_consent_basis: "synthetic_data",
    p_license: null,
    p_record_count: 0,
  });
  assert.equal(datasetError, null, `PI dataset registration failed: ${datasetError?.message}`);
  assert.ok(dataset?.id);
  await assertOneAuditEvent({
    projectId: piManagementProject, actorId: piAuth.user.id,
    action: "dataset.registered", resourceType: "research_dataset", resourceId: dataset.id,
  });

  const { data: experiment, error: experimentError } = await pi.rpc("create_research_experiment_with_audit", {
    p_project_id: piManagementProject, p_dataset_id: dataset.id,
    p_name: `Synthetic audit experiment ${suffix}`,
    p_hypothesis: "Synthetic staging assertion only.",
    p_method: "No patient data.",
    p_model_version: null, p_status: "planned", p_metrics: {}, p_notes: "Synthetic only.",
  });
  assert.equal(experimentError, null, `PI experiment creation failed: ${experimentError?.message}`);
  assert.ok(experiment?.id);
  await assertOneAuditEvent({
    projectId: piManagementProject, actorId: piAuth.user.id,
    action: "experiment.created", resourceType: "research_experiment", resourceId: experiment.id,
  });

  const { data: consent, error: consentError } = await pi.rpc("record_research_consent_with_audit", {
    p_project_id: piManagementProject, p_participant_code: `syn_${suffix}`,
    p_consent_status: "pending", p_consent_version: "staging-synthetic-v1",
    p_language: "en", p_consented_at: null, p_withdrawn_at: null,
  });
  assert.equal(consentError, null, `PI consent metadata creation failed: ${consentError?.message}`);
  assert.ok(consent?.id);
  await assertOneAuditEvent({
    projectId: piManagementProject, actorId: piAuth.user.id,
    action: "consent.recorded", resourceType: "research_consent", resourceId: consent.id,
  });
});

const auditInsertDenialEnabled = env.JINOX_TEST_AUDIT_INSERT_DENIALS_ENABLED === "1";
const auditSchemaReconciled = env.JINOX_TEST_AUDIT_SCHEMA_RECONCILED === "1";
const disposableStagingConfirmed = env.JINOX_TEST_DISPOSABLE_STAGING === "1";
const auditInsertDenialReady = piManagementEnabled
  && auditInsertDenialEnabled
  && auditSchemaReconciled
  && disposableStagingConfirmed;

test("project members and anonymous users cannot directly manufacture audit log entries", {
  skip: !auditInsertDenialReady
    ? "Requires PI fixtures plus explicit schema-reconciled, disposable-staging audit probe flags."
    : false,
}, async () => {
  // These are write probes. A policy regression could commit a forged row, so they
  // may run only against a disposable staging database that will be reset afterward.
  const { pi } = await assertPiFixture();
  const { data: piAuth, error: piAuthError } = await pi.auth.getUser();
  assert.equal(piAuthError, null);
  assert.ok(piAuth.user?.id);

  // Reuse a real dataset UUID as resource_id. It is valid for both the tracked UUID
  // and text variants; the schema must still be reconciled before this test is enabled.
  const probeResourceId = piManagementDataset;
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const probeActions = [
    "staging.direct_insert_probe",
    "staging.cross_project_insert_probe",
    "staging.anonymous_insert_probe",
  ];

  function assertPermissionDenied(error, message) {
    assert.ok(error, message);
    assert.equal(error.code, "42501",
      `${message}; expected SQLSTATE 42501 (permission denied), received ${error.code}: ${error.message}`);
  }

  async function assertProbeDidNotPersist(action) {
    const { data, error } = await owner.from("research_audit_logs")
      .select("id").eq("project_id", piManagementProject)
      .eq("resource_id", probeResourceId).eq("action", action);
    assert.equal(error, null, `Could not verify audit probe state: ${error?.message}`);
    assert.equal(data?.length, 0, `Denied audit probe ${action} must not persist`);
  }

  const { error: memberInsertError } = await pi.from("research_audit_logs").insert({
    project_id: piManagementProject,
    actor_id: piAuth.user.id,
    action: probeActions[0],
    resource_type: "research_dataset",
    resource_id: probeResourceId,
    details: { synthetic_only: true, probe: "member" },
  });
  assertPermissionDenied(memberInsertError, "Project members must not insert audit rows directly");
  await assertProbeDidNotPersist(probeActions[0]);

  const unrelated = clientFor(env.JINOX_TEST_UNRELATED_TOKEN);
  const { data: unrelatedAuth, error: unrelatedAuthError } = await unrelated.auth.getUser();
  assert.equal(unrelatedAuthError, null);
  assert.ok(unrelatedAuth.user?.id);
  const { error: unrelatedInsertError } = await unrelated.from("research_audit_logs").insert({
    project_id: piManagementProject,
    actor_id: unrelatedAuth.user.id,
    action: probeActions[1],
    resource_type: "research_dataset",
    resource_id: probeResourceId,
    details: { synthetic_only: true, probe: "unrelated-user" },
  });
  assertPermissionDenied(unrelatedInsertError, "Unrelated authenticated users must not insert project audit rows");
  await assertProbeDidNotPersist(probeActions[1]);

  const anonymous = createClient(env.JINOX_TEST_SUPABASE_URL, env.JINOX_TEST_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: anonymousInsertError } = await anonymous.from("research_audit_logs").insert({
    project_id: piManagementProject,
    actor_id: piAuth.user.id,
    action: probeActions[2],
    resource_type: "research_dataset",
    resource_id: probeResourceId,
    details: { synthetic_only: true, probe: "anonymous" },
  });
  assertPermissionDenied(anonymousInsertError, "Anonymous clients must not insert audit rows");
  await assertProbeDidNotPersist(probeActions[2]);
});
test("principal investigator can register an audited dataset", {
  skip: !piManagementEnabled ? "Set the dedicated staging PI project/dataset IDs and base authorization fixtures." : false,
}, async () => {
  const { pi } = await assertPiFixture();
  const suffix = Date.now().toString();
  const { data: dataset, error } = await pi.rpc("register_research_dataset_with_audit", {
    p_project_id: piManagementProject,
    p_name: `PI dataset fixture ${suffix}`,
    p_description: "Synthetic authorization test only.",
    p_modality: "other",
    p_source_type: "synthetic",
    p_consent_basis: "synthetic_data",
    p_license: null,
    p_record_count: 0,
  });
  assert.equal(error, null, `PI should register a dataset and its audit row atomically: ${error?.message}`);
  assert.ok(dataset?.id);
  assert.equal(dataset.project_id, piManagementProject);
  assert.equal(dataset.created_by, (await pi.auth.getUser()).data.user.id);
});

test("principal investigator can create audited experiment and consent records", {
  skip: !piManagementEnabled ? "Set the dedicated staging PI project/dataset IDs and base authorization fixtures." : false,
}, async () => {
  const { pi } = await assertPiFixture();
  const suffix = Date.now().toString();
  const { data: experiment, error: experimentError } = await pi.rpc("create_research_experiment_with_audit", {
    p_project_id: piManagementProject, p_dataset_id: piManagementDataset,
    p_name: `PI create fixture ${suffix}`, p_hypothesis: "Synthetic authorization test only.",
    p_method: "Synthetic staging fixture.", p_model_version: null, p_status: "planned",
    p_metrics: {}, p_notes: "No patient data.",
  });
  assert.equal(experimentError, null, `PI should create a governed experiment: ${experimentError?.message}`);
  assert.ok(experiment?.id);
  const { data: consent, error: consentError } = await pi.rpc("record_research_consent_with_audit", {
    p_project_id: piManagementProject, p_participant_code: `synpi_${suffix}`,
    p_consent_status: "pending", p_consent_version: "staging-synthetic-v1",
    p_language: "en", p_consented_at: null, p_withdrawn_at: null,
  });
  assert.equal(consentError, null, `PI should create governed consent metadata: ${consentError?.message}`);
  assert.ok(consent?.id);
});

test("non-manager project roles cannot create dataset, experiment or consent governance records", {
  skip: !piManagementEnabled ? "Set the dedicated staging PI project/dataset IDs and base authorization fixtures." : false,
}, async () => {
  await assertPiFixture();
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  for (const token of [env.JINOX_TEST_RESEARCHER_TOKEN, env.JINOX_TEST_REVIEWER_TOKEN, env.JINOX_TEST_VIEWER_TOKEN]) {
    const client = clientFor(token);
    const { data: auth, error: authError } = await client.auth.getUser();
    assert.equal(authError, null);
    assert.ok(auth.user?.id);
    const suffix = `${Date.now()}_${auth.user.id.slice(0, 8)}`;
    const datasetName = `Denied dataset fixture ${suffix}`;
    const experimentName = `Denied role fixture ${suffix}`;
    const participantCode = `deny_${suffix}`;
    const { count: auditCountBefore, error: auditBeforeError } = await owner.from("research_audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("project_id", piManagementProject).eq("actor_id", auth.user.id)
      .in("action", ["dataset.registered", "experiment.created", "consent.recorded"]);
    assert.equal(auditBeforeError, null);

    const { error: datasetError } = await client.rpc("register_research_dataset_with_audit", {
      p_project_id: piManagementProject,
      p_name: datasetName,
      p_description: "Synthetic negative test.",
      p_modality: "other",
      p_source_type: "synthetic",
      p_consent_basis: "synthetic_data",
      p_license: null,
      p_record_count: 0,
    });
    assert.ok(datasetError, "Researcher/reviewer/viewer must not register project datasets");

    const { error: experimentError } = await client.rpc("create_research_experiment_with_audit", {
      p_project_id: piManagementProject, p_dataset_id: piManagementDataset,
      p_name: experimentName, p_hypothesis: "Synthetic negative test.",
      p_method: "Synthetic staging fixture.", p_model_version: null, p_status: "planned",
      p_metrics: {}, p_notes: "No patient data.",
    });
    assert.ok(experimentError, "Non-manager roles must not create managed experiment records");
    const { error: consentError } = await client.rpc("record_research_consent_with_audit", {
      p_project_id: piManagementProject, p_participant_code: participantCode,
      p_consent_status: "pending", p_consent_version: "staging-synthetic-v1",
      p_language: "en", p_consented_at: null, p_withdrawn_at: null,
    });
    assert.ok(consentError, "Non-manager roles must not create consent governance records");

    for (const [table, column, value] of [
      ["research_datasets", "name", datasetName],
      ["research_experiments", "name", experimentName],
      ["research_consents", "participant_code", participantCode],
    ]) {
      const { data: rows, error: stateError } = await owner.from(table)
        .select("id").eq("project_id", piManagementProject).eq(column, value);
      assert.equal(stateError, null, `Owner could not verify rollback state for ${table}: ${stateError?.message}`);
      assert.equal(rows.length, 0, `Denied ${table} RPC must not leave a partial row`);
    }

    const { count: auditCountAfter, error: auditAfterError } = await owner.from("research_audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("project_id", piManagementProject).eq("actor_id", auth.user.id)
      .in("action", ["dataset.registered", "experiment.created", "consent.recorded"]);
    assert.equal(auditAfterError, null);
    assert.equal(auditCountAfter, auditCountBefore, "Denied governance RPCs must not leave partial audit rows");
  }
});

const ownerInvariantEnabled = baseEnabled && env.JINOX_TEST_OWNER_GUARD_ENABLED === "1" && Boolean(env.JINOX_TEST_OWNER_INVARIANT_PROJECT_ID);
test("the canonical project creator cannot delete or demote their owner membership", {
  skip: !ownerInvariantEnabled ? "Enable only after the owner-guard trigger migration is applied to disposable staging and the dedicated fixture is configured." : false,
}, async () => {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const projectId = env.JINOX_TEST_OWNER_INVARIANT_PROJECT_ID;
  const { data: auth, error: authError } = await owner.auth.getUser();
  assert.equal(authError, null);
  assert.ok(auth.user?.id);

  const { data: project, error: projectError } = await owner.from("research_projects")
    .select("owner_id").eq("id", projectId).single();
  assert.equal(projectError, null);
  assert.equal(project.owner_id, auth.user.id,
    "The disposable fixture project must be owned by the configured owner identity");

  const membershipQuery = () => owner.from("research_project_members")
    .select("role").eq("project_id", projectId).eq("user_id", auth.user.id).single();
  const { data: before, error: beforeError } = await membershipQuery();
  assert.equal(beforeError, null);
  assert.equal(before.role, "owner");

  const { error: deleteError } = await owner.from("research_project_members")
    .delete().eq("project_id", projectId).eq("user_id", auth.user.id);
  assert.ok(deleteError, "The canonical project creator must not delete their owner membership");

  const { error: demoteError } = await owner.from("research_project_members")
    .update({ role: "researcher" })
    .eq("project_id", projectId).eq("user_id", auth.user.id);
  assert.ok(demoteError, "The canonical project creator must not demote their owner membership");

  const { data: after, error: afterError } = await membershipQuery();
  assert.equal(afterError, null);
  assert.equal(after.role, "owner", "Rejected membership changes must leave the owner row intact");
});

// Optional strict mode for the dedicated staging workflow. Ordinary PR CI may skip
// integration tests when staging fixtures are unavailable; strict staging must not.
if (env.JINOX_REQUIRE_STAGING_TESTS === "1") {
  const strictRequired = [
    ...baseRequired,
    "JINOX_TEST_PRINCIPAL_INVESTIGATOR_TOKEN",
    ...(env.JINOX_TEST_OWNER_GUARD_ENABLED === "1" ? ["JINOX_TEST_OWNER_INVARIANT_PROJECT_ID"] : []),
    "JINOX_TEST_PI_MANAGEMENT_PROJECT_ID",
    "JINOX_TEST_PI_MANAGEMENT_DATASET_ID",
    ...(env.JINOX_TEST_AUDIT_INSERT_DENIALS_ENABLED === "1"
      ? ["JINOX_TEST_AUDIT_SCHEMA_RECONCILED", "JINOX_TEST_DISPOSABLE_STAGING"]
      : []),
    "JINOX_TEST_ASSIGNED_ITEM_ID",
    "JINOX_TEST_ASSIGNED_ASSET_ID",
    "JINOX_TEST_PENDING_ASSET_ID",
    ...annotationVars,
    ...reviewVars,
    ...curationVars,
  ];
  const missingStrict = [...new Set(strictRequired)].filter((key) => !env[key]);
  if (missingStrict.length) {
    throw new Error(
      `Strict staging integration mode requires all fixtures. Missing: ${missingStrict.join(", ")}`,
    );
  }
}
