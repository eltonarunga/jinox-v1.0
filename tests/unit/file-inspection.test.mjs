import assert from "node:assert/strict";
import test from "node:test";
import { detectFileKind, inspectUploadBytes, inspectionPipelineReady, malwareScanConfigured } from "../../lib/intake/file-inspection.ts";

function bytesFrom(values) {
  return Uint8Array.from(values);
}

test("detects JPEG, PNG and DICOM signatures", () => {
  assert.equal(detectFileKind(bytesFrom([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
  assert.equal(detectFileKind(bytesFrom([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  const dicom = new Uint8Array(132);
  dicom.set([0x44, 0x49, 0x43, 0x4d], 128);
  assert.equal(detectFileKind(dicom), "dicom");
});

test("rejects mismatched or empty content and never promotes files", () => {
  const mismatch = inspectUploadBytes({
    bytes: bytesFrom([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    declaredExtension: ".jpg",
    maxBytes: 1024,
  });
  assert.equal(mismatch.decision, "reject");
  assert.ok(mismatch.reasons.includes("content_signature_mismatch"));

  const empty = inspectUploadBytes({
    bytes: new Uint8Array(),
    declaredExtension: ".png",
    maxBytes: 1024,
  });
  assert.equal(empty.decision, "reject");
  assert.ok(empty.reasons.includes("empty_file"));

  const jpeg = inspectUploadBytes({
    bytes: bytesFrom([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    declaredExtension: ".jpg",
    maxBytes: 1024,
  });
  assert.equal(jpeg.decision, "quarantine");
  assert.equal(jpeg.detectedKind, "jpeg");
});

test("incomplete PNG or TIFF signatures are unrecognized", () => {
  assert.equal(detectFileKind(bytesFrom([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x00])), null);
  assert.equal(detectFileKind(bytesFrom([0x49, 0x49, 0x00, 0x00])), null);
  assert.equal(detectFileKind(bytesFrom([0x49, 0x49, 0x2a, 0x00])), "tiff");
});

test("unrecognized content is rejected regardless of declared extension", () => {
  const unknown = inspectUploadBytes({
    bytes: bytesFrom([0x00, 0x01, 0x02, 0x03, 0x04]),
    declaredExtension: ".bin",
    maxBytes: 1024,
  });
  assert.equal(unknown.decision, "reject");
  assert.ok(unknown.reasons.includes("unrecognized_content_signature"));
  assert.ok(unknown.reasons.includes("unsupported_declared_extension"));
});

test("archives stay rejected until isolated inspection exists", () => {
  const zip = inspectUploadBytes({
    bytes: bytesFrom([0x50, 0x4b, 0x03, 0x04, 0x00]),
    declaredExtension: ".zip",
    maxBytes: 1024,
  });
  assert.equal(zip.decision, "reject");
  assert.ok(zip.reasons.includes("archive_requires_isolated_inspection"));
});

test("malware scanning and intake promotion stay disabled by default", () => {
  assert.equal(malwareScanConfigured(), false);
  assert.equal(inspectionPipelineReady(), false);
});
