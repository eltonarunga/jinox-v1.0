import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const bucket = "jinox-clinical-assets";
// Hard bind destructive probes to the dedicated staging project. This is a
// public project reference, not a credential; never accept an arbitrary URL.
const EXPECTED_STAGING_PROJECT_REF = "qjodfkykbtglleynbqid";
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

function assertDedicatedStagingTarget() {
  let parsed;
  try {
    parsed = new URL(env.JINOX_TEST_SUPABASE_URL);
  } catch {
    throw new Error("Strict storage integrity tests require a valid dedicated staging Supabase URL");
  }

  assert.equal(parsed.protocol, "https:", "Storage integrity probes require HTTPS");
  assert.equal(
    parsed.hostname,
    `${EXPECTED_STAGING_PROJECT_REF}.supabase.co`,
    "Storage integrity probes are hard-bound to the dedicated jinox-staging Supabase project",
  );
  assert.equal(parsed.username, "", "Supabase URL must not contain embedded credentials");
  assert.equal(parsed.password, "", "Supabase URL must not contain embedded credentials");
  assert.equal(parsed.port, "", "Supabase URL must use the standard HTTPS port");
  assert.equal(parsed.pathname, "/", "Supabase URL must be the project root");
}

if (strict) assertDedicatedStagingTarget();

function clientFor(token) {
  return createClient(env.JINOX_TEST_SUPABASE_URL, env.JINOX_TEST_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

async function downloadObject(client, path) {
  return client.storage.from(bucket).download(path);
}

function isObjectNotFound(error) {
  // A message is not an authorization/absence signal: proxies and Storage
  // errors can include "object not found" alongside a 403 or 500.
  const status = Number(error?.status ?? error?.statusCode);
  return status === 404;
}

async function assertObjectAbsent(client, path) {
  const { data, error } = await downloadObject(client, path);
  if (error) {
    assert.ok(
      isObjectNotFound(error),
      `Could not verify object absence; Storage returned a non-404 error: ${error.message}`,
    );
    return;
  }
  assert.equal(data, null, "Storage object must be absent");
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
  const initial = await downloadObject(owner, path);
  const unchanged = !initial.error && initial.data && await sameBytes(initial.data, original);

  if (unchanged) return true;

  // A restore request can itself have an ambiguous response. Always read the
  // object after each attempt, regardless of the upload error, and retry once
  // if the bytes are still missing or different.
  let lastRestoreError;
  let lastReadError = initial.error;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const restore = await owner.storage.from(bucket).upload(path, original, {
      contentType,
      upsert: true,
    });
    lastRestoreError = restore.error;

    const verification = await downloadObject(owner, path);
    lastReadError = verification.error;
    if (!verification.error && verification.data && await sameBytes(verification.data, original)) {
      // Return false so the caller fails the authorization assertion even
      // though the disposable fixture has been recovered.
      return false;
    }
  }

  throw new Error(
    `Registered storage fixture was changed and could not be verified as restored after two attempts. ` +
    `Last restore error: ${lastRestoreError?.message ?? "none"}; ` +
    `last read error: ${lastReadError?.message ?? "none"}; path: ${path}`,
  );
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

  try {
    // Start cleanup scope before upload: Storage may commit the object even if
    // the client receives an error response.
    const { error: uploadError } = await owner.storage.from(bucket).upload(path, fixture, {
      contentType: "application/json",
      upsert: false,
    });
    assert.equal(uploadError, null, `Could not create synthetic orphan fixture: ${uploadError?.message}`);

    const { data: registered, error: lookupError } = await owner.from("clinical_assets")
      .select("id").eq("storage_path", path);
    assert.equal(lookupError, null);
    assert.equal(registered?.length ?? 0, 0, "Orphan fixture must not have an asset metadata row");

    const { error: removeError } = await owner.storage.from(bucket).remove([path]);
    assert.equal(removeError, null, `Owner should be able to remove an unregistered orphan: ${removeError?.message}`);
    await assertObjectAbsent(owner, path);
  } finally {
    // Retry cleanup even after an ambiguous upload response. A permission or
    // network error must never be treated as proof that the object is absent.
    const { error: cleanupError } = await owner.storage.from(bucket).remove([path]);
    assert.equal(cleanupError, null, `Orphan cleanup failed: ${cleanupError?.message}`);
    await assertObjectAbsent(owner, path);
  }
});

if (!enabled) {
  test("storage integrity prerequisites", {
    skip: skipReason,
  }, () => {});
}
