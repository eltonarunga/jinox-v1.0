import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const bucket = "jinox-clinical-assets";
const required = [
  "JINOX_TEST_SUPABASE_URL",
  "JINOX_TEST_SUPABASE_ANON_KEY",
  "JINOX_TEST_OWNER_TOKEN",
  "JINOX_TEST_UNRELATED_TOKEN",
  "JINOX_TEST_PENDING_ASSET_ID",
];
const missing = required.filter((key) => !env[key]);
const strict = env.JINOX_REQUIRE_STORAGE_INTEGRITY_TESTS === "1";

if (strict && missing.length) {
  throw new Error(`Strict storage integrity tests require staging fixtures. Missing: ${missing.join(", ")}`);
}

const enabled = missing.length === 0;
const storageTest = enabled ? test : test.skip;

function clientFor(token) {
  return createClient(env.JINOX_TEST_SUPABASE_URL, env.JINOX_TEST_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function downloadObject(client, path) {
  return client.storage.from(bucket).download(path);
}

async function restoreObject(owner, path, original, contentType) {
  const { data: current, error: readError } = await downloadObject(owner, path);
  const { error: restoreError } = await owner.storage.from(bucket).upload(path, original, {
    contentType,
    upsert: !readError && Boolean(current),
  });
  assert.equal(restoreError, null, `Could not restore disposable storage fixture: ${restoreError?.message}`);
}

async function getPendingAsset(owner) {
  const { data: userData, error: userError } = await owner.auth.getUser();
  assert.equal(userError, null);
  assert.ok(userData.user?.id);

  const { data: asset, error } = await owner.from("clinical_assets")
    .select("id,case_id,owner_id,status,storage_path,content_type,byte_size")
    .eq("id", env.JINOX_TEST_PENDING_ASSET_ID)
    .single();
  assert.equal(error, null, `Pending asset fixture is not readable: ${error?.message}`);
  assert.equal(asset.owner_id, userData.user.id, "Pending asset fixture must belong to the owner token");
  assert.equal(asset.status, "pending_review", "Storage integrity fixture must remain pending review");
  assert.ok(asset.storage_path);

  const { data: clinicalCase, error: caseError } = await owner.from("clinical_cases")
    .select("status,consent_status").eq("id", asset.case_id).single();
  assert.equal(caseError, null, `Case fixture must be readable: ${caseError?.message}`);
  assert.equal(clinicalCase.status, "open", "Orphan cleanup fixture requires an open case");
  assert.ok(["obtained", "ethics_waiver"].includes(clinicalCase.consent_status),
    "Orphan cleanup fixture requires documented consent or an ethics waiver");

  return { userId: userData.user.id, asset };
}

storageTest("asset owner cannot overwrite or delete a registered clinical object", async () => {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const { asset } = await getPendingAsset(owner);
  const { data: original, error: originalError } = await downloadObject(owner, asset.storage_path);
  assert.equal(originalError, null, `Registered object must be readable by its owner: ${originalError?.message}`);
  assert.ok(original);

  const replacement = new Blob(["JinoX storage overwrite denial probe"], { type: asset.content_type });
  const { error: overwriteError } = await owner.storage.from(bucket).upload(
    asset.storage_path,
    replacement,
    { contentType: asset.content_type, upsert: true }
  );

  // If the policy is unexpectedly permissive, restore the synthetic fixture before failing.
  if (!overwriteError) await restoreObject(owner, asset.storage_path, original, asset.content_type);
  assert.ok(overwriteError, "An owner must not overwrite a registered asset object");

  const { data: afterOverwrite, error: afterOverwriteError } = await downloadObject(owner, asset.storage_path);
  assert.equal(afterOverwriteError, null, "Registered object must remain present after denied overwrite");
  assert.equal(afterOverwrite.size, original.size, "Registered object size must remain unchanged");

  await owner.storage.from(bucket).remove([asset.storage_path]);
  const { data: afterDelete, error: afterDeleteError } = await downloadObject(owner, asset.storage_path);

  // Restore the disposable object if the current policy allowed deletion.
  if (afterDeleteError || !afterDelete) {
    await restoreObject(owner, asset.storage_path, original, asset.content_type);
  }
  assert.equal(afterDeleteError, null, "An owner must not delete a registered asset object");
  assert.ok(afterDelete, "Registered object must remain present after a delete attempt");
});

storageTest("unrelated user cannot overwrite or delete another user's registered object", async () => {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const unrelated = clientFor(env.JINOX_TEST_UNRELATED_TOKEN);
  const { asset } = await getPendingAsset(owner);
  const { data: original, error: originalError } = await downloadObject(owner, asset.storage_path);
  assert.equal(originalError, null);
  assert.ok(original);

  const { error: overwriteError } = await unrelated.storage.from(bucket).upload(
    asset.storage_path,
    new Blob(["unrelated overwrite denial probe"], { type: asset.content_type }),
    { contentType: asset.content_type, upsert: true }
  );
  if (!overwriteError) await restoreObject(owner, asset.storage_path, original, asset.content_type);
  assert.ok(overwriteError, "An unrelated user must not overwrite another user's registered object");

  await unrelated.storage.from(bucket).remove([asset.storage_path]);
  const { data: afterDelete, error: afterDeleteError } = await downloadObject(owner, asset.storage_path);
  if (afterDeleteError || !afterDelete) {
    await restoreObject(owner, asset.storage_path, original, asset.content_type);
  }
  assert.equal(afterDeleteError, null, "Unrelated delete attempt must not remove the registered object");
  assert.ok(afterDelete);
});

storageTest("owner can remove an unregistered orphan from their open synthetic case", async () => {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const { userId, asset } = await getPendingAsset(owner);
  const path = `${userId}/${asset.case_id}/${randomUUID()}-storage-orphan-probe.json`;
  const fixture = new Blob(['{"synthetic":true,"purpose":"orphan-cleanup-test"}'], {
    type: "application/json",
  });

  const { error: uploadError } = await owner.storage.from(bucket).upload(path, fixture, {
    contentType: "application/json",
    upsert: false,
  });
  assert.equal(uploadError, null, `Could not create synthetic orphan fixture: ${uploadError?.message}`);

  try {
    const { data: registered, error: lookupError } = await owner.from("clinical_assets")
      .select("id").eq("storage_path", path);
    assert.equal(lookupError, null);
    assert.equal(registered?.length ?? 0, 0, "Orphan fixture must not have an asset metadata row");

    await owner.storage.from(bucket).remove([path]);
    const { data: remaining, error: remainingError } = await downloadObject(owner, path);
    assert.ok(remainingError || !remaining, "Owner should be able to remove an unregistered orphan object");
  } finally {
    const { data: remaining, error: remainingError } = await downloadObject(owner, path);
    if (!remainingError && remaining) {
      const { error: cleanupError } = await owner.storage.from(bucket).remove([path]);
      assert.equal(cleanupError, null, `Orphan cleanup failed: ${cleanupError?.message}`);
    }
  }
});

if (!enabled) {
  test("storage integrity prerequisites", {
    skip: `Set staging-only variables: ${missing.join(", ")}`,
  }, () => {});
}
