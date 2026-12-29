import assert from "node:assert/strict";
import test from "node:test";
import { assetPreviewPath, isAssetId, previewContentType } from "../../lib/storage/asset-preview.ts";

test("accepts UUID asset identifiers and builds a same-origin preview path", () => {
  const assetId = "11111111-1111-4111-8111-111111111111";
  assert.equal(isAssetId(assetId), true);
  assert.equal(assetPreviewPath(assetId), `/api/research/assets/${assetId}/content`);
});

test("rejects malformed asset identifiers", () => {
  assert.equal(isAssetId("../secret"), false);
  assert.equal(isAssetId("not-a-uuid"), false);
  assert.equal(isAssetId(""), false);
});

test("allows only known preview content types", () => {
  assert.equal(previewContentType("image/jpeg"), "image/jpeg");
  assert.equal(previewContentType("IMAGE/PNG"), "image/png");
  assert.equal(previewContentType("text/html"), "application/octet-stream");
  assert.equal(previewContentType(null), "application/octet-stream");
});
