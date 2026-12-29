export type InspectionDecision = "reject" | "quarantine";

export type FileInspectionResult = {
  decision: InspectionDecision;
  reasons: string[];
  detectedKind: string | null;
};

const SIGNATURES: Array<{ kind: string; test: (bytes: Uint8Array) => boolean }> = [
  { kind: "jpeg", test: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  { kind: "png", test: (bytes) => bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a },
  { kind: "webp", test: (bytes) => bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP" },
  { kind: "tiff", test: (bytes) => bytes.length >= 4 && ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)) },
  { kind: "dicom", test: (bytes) => bytes.length >= 132 && ascii(bytes, 128, 4) === "DICM" },
  { kind: "zip", test: (bytes) => bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) },
  { kind: "pdf", test: (bytes) => bytes.length >= 5 && ascii(bytes, 0, 4) === "%PDF" },
];

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

export function detectFileKind(bytes: Uint8Array): string | null {
  return SIGNATURES.find((entry) => entry.test(bytes))?.kind ?? null;
}

export function inspectUploadBytes(input: {
  bytes: Uint8Array;
  declaredExtension: string;
  maxBytes: number;
}): FileInspectionResult {
  const reasons: string[] = [];
  if (input.bytes.byteLength <= 0) reasons.push("empty_file");
  if (input.bytes.byteLength > input.maxBytes) reasons.push("oversized_file");

  const detectedKind = detectFileKind(input.bytes);
  const extension = input.declaredExtension.toLowerCase();
  const expectedKinds: Record<string, string[]> = {
    ".jpg": ["jpeg"],
    ".jpeg": ["jpeg"],
    ".png": ["png"],
    ".webp": ["webp"],
    ".tif": ["tiff"],
    ".tiff": ["tiff"],
    ".dcm": ["dicom"],
    ".dicom": ["dicom"],
    ".zip": ["zip"],
  };

  if (!expectedKinds[extension]) {
    reasons.push("unsupported_declared_extension");
  }
  if (detectedKind && expectedKinds[extension] && !expectedKinds[extension].includes(detectedKind)) {
    reasons.push("content_signature_mismatch");
  }
  if (!detectedKind) {
    reasons.push("unrecognized_content_signature");
  }
  if (detectedKind === "pdf") {
    reasons.push("unsupported_pdf_intake");
  }
  if (extension === ".zip" || detectedKind === "zip") {
    reasons.push("archive_requires_isolated_inspection");
  }

  return {
    decision: reasons.length ? "reject" : "quarantine",
    reasons,
    detectedKind,
  };
}

export function malwareScanConfigured(): boolean {
  return process.env.JINOX_MALWARE_SCAN_ENABLED === "true" && Boolean(process.env.JINOX_MALWARE_SCAN_URL);
}

export function inspectionPipelineReady(): boolean {
  return false;
}
