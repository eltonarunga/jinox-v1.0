const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAssetId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function assetPreviewPath(assetId: string): string {
  return `/api/research/assets/${assetId}/content`;
}

export function previewContentType(contentType: string | null | undefined): string {
  const normalized = (contentType ?? "").trim().toLowerCase();
  if (
    normalized === "image/jpeg" ||
    normalized === "image/png" ||
    normalized === "image/webp" ||
    normalized === "image/tiff" ||
    normalized === "application/dicom" ||
    normalized === "application/pdf" ||
    normalized === "text/csv" ||
    normalized === "application/json"
  ) {
    return normalized;
  }
  return "application/octet-stream";
}
