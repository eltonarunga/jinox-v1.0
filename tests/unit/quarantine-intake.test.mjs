import assert from "node:assert/strict";
import test from "node:test";
import {
  inspectQuarantineUpload,
  quarantineIntakeEnabled,
  quarantineObjectPath,
  QUARANTINE_MAX_BYTES,
} from "../../lib/intake/quarantine-intake.ts";

test("quarantine intake stays disabled unless the server flag is exactly true", () => {
  const previous = process.env.JINOX_QUARANTINE_INTAKE_ENABLED;
  delete process.env.JINOX_QUARANTINE_INTAKE_ENABLED;
  assert.equal(quarantineIntakeEnabled(), false);
  process.env.JINOX_QUARANTINE_INTAKE_ENABLED = "TRUE";
  assert.equal(quarantineIntakeEnabled(), false);
  process.env.JINOX_QUARANTINE_INTAKE_ENABLED = "true";
  assert.equal(quarantineIntakeEnabled(), true);
  if (previous === undefined) delete process.env.JINOX_QUARANTINE_INTAKE_ENABLED;
  else process.env.JINOX_QUARANTINE_INTAKE_ENABLED = previous;
});

test("matching synthetic signatures quarantine and never promote", () => {
  const result = inspectQuarantineUpload({
    bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    declaredExtension: ".jpg",
  });
  assert.equal(result.decision, "quarantine");
  assert.equal(result.detectedKind, "jpeg");
});

test("unrecognized or oversized payloads are rejected", () => {
  const unknown = inspectQuarantineUpload({
    bytes: Uint8Array.from([0x00, 0x01, 0x02, 0x03]),
    declaredExtension: ".bin",
  });
  assert.equal(unknown.decision, "reject");

  const oversized = inspectQuarantineUpload({
    bytes: new Uint8Array(QUARANTINE_MAX_BYTES + 1),
    declaredExtension: ".jpg",
  });
  assert.equal(oversized.decision, "reject");
  assert.ok(oversized.reasons.includes("oversized_file"));
});

test("quarantine object paths do not include the original filename", () => {
  assert.equal(
    quarantineObjectPath("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"),
    "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222",
  );
});
