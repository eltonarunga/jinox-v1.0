import { inspectUploadBytes, type FileInspectionResult } from "./file-inspection.ts";

export const QUARANTINE_BUCKET = "jinox-quarantine-assets";
export const QUARANTINE_MAX_BYTES = 10 * 1024 * 1024;

export function quarantineIntakeEnabled(): boolean {
  return process.env.JINOX_QUARANTINE_INTAKE_ENABLED === "true";
}

export function inspectQuarantineUpload(input: {
  bytes: Uint8Array;
  declaredExtension: string;
}): FileInspectionResult {
  return inspectUploadBytes({
    bytes: input.bytes,
    declaredExtension: input.declaredExtension,
    maxBytes: QUARANTINE_MAX_BYTES,
  });
}

export function quarantineObjectPath(userId: string, objectId: string): string {
  return `${userId}/${objectId}`;
}
