/**
 * Public aggregate reads remain disabled until the data owner has approved
 * source provenance, publication rights, and the exact public dataset.
 *
 * This flag is an application-level fail-closed gate. It does not replace
 * database RLS or least-privilege grants. Only the exact value "true" enables it.
 */
export function isPublicAggregateDataReleaseEnabled(): boolean {
  return process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED === "true";
}
