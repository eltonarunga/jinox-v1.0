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

const enabled = strict;
const storageTest = enabled ? test : test.skip;
const skipReason = "Set JINOX_REQUIRE_STORAGE_INTEGRITY_TESTS=1 only in the dedicated staging workflow";

function clientFor(token) {
  return createClient(env.JINOX_TEST_SUPABASE_URL, env.JINOX_TEST_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function downloadObject(client, path) {
  return client.storage.from(bucket).download(path);
}

async function sameBytes(left, right) {
  return Buffer.from(await left.arrayBuffer()).equals(Buffer.from(await right.arrayBuffer()));
}

/**
 * Confirm that a registered staging fixture still contains its original bytes.
 * Always attempt restoration on a missing, unreadable, or changed object. This
 * covers ambiguous network failures where the server may have committed a write
 * even though the client received an error response.
 */
async function assertOriginalObject(owner, path, original, contentType) {
  let { data: current, error: readError } = await downloadObject(owner, path);
  const unchanged = !readError && current && await sameBytes(current, original);

  if (!unchanged) {
    const { error: restoreError } = await owner.storage.from(bucket).upload(path, original, {
      contentType,
      upsert: true,
    });
    assert.equal(
      restoreError,
      null,
      `Could not restore disposable storage fixture: ${restoreError?.message ?? readError?.message ?? "unknown error"}`,
    );

    const restored = await downloadObject(owner, path);
    current = restored.data;
    readError = restored.error;
    assert.equal(readError, null, `Could not verify restored storage fixture: ${readError?.message}`);
    assert.ok(current, "Restored storage fixture must exist");
    assert.equal(await sameBytes(current, original), true, "Restored storage fixture bytes must match the original");
  }

  assert.equal(readError, null, `Registered object must remain readable: ${readError?.message}`);
  assert.ok(current, "Registered object must remain present");
  assert.equal(await sameBytes(current, original), true, "Registered object bytes must remain unchanged");
  return Boolean(unchanged);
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
  let overwriteError;
  let overwritePreserved;
  try {
    ({ error: overwriteError } = await owner.storage.from(bucket).upload(
      asset.storage_path,
      replacement,
      { contentType: asset.content_type, upsert: true },
    ));
  } finally {
    // Verify bytes even when the upload response is an error: the server may
    // have committed the write before the response was lost.
    overwritePreserved = await assertOriginalObject(owner, asset.storage_path, original, asset.content_type);
  }
  assert.ok(overwriteError, "An owner must not overwrite a registered asset object");
  assert.equal(overwritePreserved, true, "An overwrite attempt must not change registered object bytes");

  let deletePreserved;
  try {
    await owner.storage.from(bucket).remove([asset.storage_path]);
  } finally {
    deletePreserved = await assertOriginalObject(owner, asset.storage_path, original, asset.content_type);
  }
  assert.equal(deletePreserved, true, "A delete attempt must not remove or change a registered object");
});

storageTest("unrelated user cannot overwrite or delete another user's registered object", async () => {
  const owner = clientFor(env.JINOX_TEST_OWNER_TOKEN);
  const unrelated = clientFor(env.JINOX_TEST_UNRELATED_TOKEN);
  const { asset } = await getPendingAsset(owner);
  const { data: original, error: originalError } = await downloadObject(owner, asset.storage_path);
  assert.equal(originalError, null);
  assert.ok(original);

  let overwriteError;
  let overwritePreserved;
  try {
    ({ error: overwriteError } = await unrelated.storage.from(bucket).upload(
      asset.storage_path,
      new Blob(["unrelated overwrite denial probe"], { type: asset.content_type }),
      { contentType: asset.content_type, upsert: true },
    ));
  } finally {
    overwritePreserved = await assertOriginalObject(owner, asset.storage_path, original, asset.content_type);
  }
  assert.ok(overwriteError, "An unrelated user must not overwrite another user's registered object");
  assert.equal(overwritePreserved, true, "An unrelated overwrite attempt must not change registered object bytes");

  let deletePreserved;
  try {
    await unrelated.storage.from(bucket).remove([asset.storage_path]);
  } finally {
    deletePreserved = await assertOriginalObject(owner, asset.storage_path, original, asset.content_type);
  }
  assert.equal(deletePreserved, true, "An unrelated delete attempt must not remove or change a registered object");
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

    const { error: removeError } = await owner.storage.from(bucket).remove([path]);
    assert.equal(removeError, null, `Owner should be able to remove an unregistered orphan: ${removeError?.message}`);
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
    skip: skipReason,
  }, () => {});
}
