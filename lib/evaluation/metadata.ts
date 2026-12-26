/**
 * Synthetic-only evaluation metadata contract.
 *
 * This module validates provenance and reproducibility metadata without
 * accepting source files, clinical content, direct identifiers, or model prompts.
 * It is an offline Stage 0 contract; it is not a database schema or runner.
 */

export type DatasetModality =
  | "panoramic_xray"
  | "periapical_xray"
  | "bitewing_xray"
  | "cbct"
  | "intraoral_photo"
  | "structured_observation"
  | "environmental_sample";

export type SyntheticDatasetRelease = {
  schemaVersion: "1.0";
  kind: "dataset_release";
  dataOrigin: "synthetic";
  datasetId: string;
  releaseId: string;
  projectId: string;
  sourceStudyCode: string;
  modality: DatasetModality;
  generator: { name: string; version: string };
  createdAt: string;
  recordCount: number;
  manifestChecksum: string;
  items: Array<{
    recordKey: string;
    subjectKey: string;
    assetChecksum: string;
  }>;
};

export type SyntheticSplitManifest = {
  schemaVersion: "1.0";
  kind: "split_manifest";
  dataOrigin: "synthetic";
  splitId: string;
  datasetReleaseId: string;
  datasetManifestChecksum: string;
  algorithm: string;
  algorithmVersion: string;
  seed: number;
  createdAt: string;
  splitChecksum: string;
  partitions: {
    train: string[];
    validation: string[];
    test: string[];
  };
};

export type SyntheticEvaluationRun = {
  schemaVersion: "1.0";
  kind: "evaluation_run";
  dataOrigin: "synthetic";
  runId: string;
  taskId: string;
  protocolVersion: string;
  datasetReleaseId: string;
  datasetManifestChecksum: string;
  splitId: string;
  splitChecksum: string;
  model: { artifactId: string; artifactChecksum: string; providerRevision: string };
  codeCommit: string;
  dependencyLockChecksum: string;
  preprocessingVersion: string;
  configurationChecksum: string;
  randomSeed: number;
  startedAt: string;
  completedAt: string;
  metrics: Array<{ name: string; value: number; denominator: number }>;
};

export type ContractResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const SHA256_PATTERN = /^sha256:[a-f0-9]{64}$/;
const COMMIT_PATTERN = /^[a-f0-9]{40}$/;
const SAFE_LABEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/+-]{2,127}$/;
const SYNTHETIC_KEY_PATTERN = /^syn-[A-Za-z0-9][A-Za-z0-9._:-]{2,120}$/;
const MODALITIES = new Set<DatasetModality>([
  "panoramic_xray",
  "periapical_xray",
  "bitewing_xray",
  "cbct",
  "intraoral_photo",
  "structured_observation",
  "environmental_sample",
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isText(value: unknown, max = 128): value is string {
  return typeof value === "string" && value.length <= max && SAFE_LABEL_PATTERN.test(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

function isSyntheticKey(value: unknown): value is string {
  return typeof value === "string" && SYNTHETIC_KEY_PATTERN.test(value);
}

function isChecksum(value: unknown): value is string {
  return typeof value === "string" && SHA256_PATTERN.test(value);
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

function fail<T>(error: string): ContractResult<T> {
  return { success: false, error };
}

export function validateSyntheticDatasetRelease(input: unknown): ContractResult<SyntheticDatasetRelease> {
  if (!isObject(input)) return fail("Dataset release must be an object.");
  if (!hasExactKeys(input, [
    "schemaVersion", "kind", "dataOrigin", "datasetId", "releaseId", "projectId",
    "sourceStudyCode", "modality", "generator", "createdAt", "recordCount",
    "manifestChecksum", "items",
  ])) return fail("Dataset release contains unsupported fields.");

  if (input.schemaVersion !== "1.0" || input.kind !== "dataset_release" || input.dataOrigin !== "synthetic") {
    return fail("Only schema 1.0 synthetic dataset releases are supported.");
  }
  if (![input.datasetId, input.releaseId, input.projectId, input.sourceStudyCode].every(isId)) {
    return fail("Dataset, release, project and source-study identifiers must be valid opaque IDs.");
  }
  if (typeof input.modality !== "string" || !MODALITIES.has(input.modality as DatasetModality)) {
    return fail("Dataset modality is not supported.");
  }
  if (!isObject(input.generator) || !hasExactKeys(input.generator, ["name", "version"])
    || !isText(input.generator.name, 100) || !isText(input.generator.version, 64)) {
    return fail("Synthetic generator name and version are required.");
  }
  if (!isIsoTimestamp(input.createdAt)) return fail("createdAt must be a canonical UTC timestamp.");
  if (!Number.isSafeInteger(input.recordCount) || (input.recordCount as number) < 1 || (input.recordCount as number) > 50_000) {
    return fail("recordCount must be an integer between 1 and 50,000.");
  }
  if (!isChecksum(input.manifestChecksum)) return fail("manifestChecksum must be a SHA-256 checksum.");
  if (!Array.isArray(input.items) || input.items.length !== input.recordCount) {
    return fail("items must contain exactly recordCount entries.");
  }

  const recordKeys = new Set<string>();
  for (const item of input.items) {
    if (!isObject(item) || !hasExactKeys(item, ["recordKey", "subjectKey", "assetChecksum"])) {
      return fail("Each dataset item must contain only recordKey, subjectKey and assetChecksum.");
    }
    if (!isSyntheticKey(item.recordKey) || !isSyntheticKey(item.subjectKey) || !isChecksum(item.assetChecksum)) {
      return fail("Dataset item keys must use the syn- prefix and the asset checksum must be valid.");
    }
    if (recordKeys.has(item.recordKey)) return fail("Dataset recordKey values must be unique.");
    recordKeys.add(item.recordKey);
  }

  return { success: true, data: input as unknown as SyntheticDatasetRelease };
}

export function validateSyntheticSplitManifest(
  input: unknown,
  release: SyntheticDatasetRelease,
): ContractResult<SyntheticSplitManifest> {
  if (!isObject(input)) return fail("Split manifest must be an object.");
  if (!hasExactKeys(input, [
    "schemaVersion", "kind", "dataOrigin", "splitId", "datasetReleaseId",
    "datasetManifestChecksum", "algorithm", "algorithmVersion", "seed",
    "createdAt", "splitChecksum", "partitions",
  ])) return fail("Split manifest contains unsupported fields.");
  if (input.schemaVersion !== "1.0" || input.kind !== "split_manifest" || input.dataOrigin !== "synthetic") {
    return fail("Only schema 1.0 synthetic split manifests are supported.");
  }
  if (!isId(input.splitId) || input.datasetReleaseId !== release.releaseId
    || input.datasetManifestChecksum !== release.manifestChecksum) {
    return fail("Split manifest must reference the exact dataset release and checksum.");
  }
  if (!isText(input.algorithm, 100) || !isText(input.algorithmVersion, 64)
    || !Number.isSafeInteger(input.seed) || (input.seed as number) < 0) {
    return fail("Split algorithm, version and non-negative integer seed are required.");
  }
  if (!isIsoTimestamp(input.createdAt) || !isChecksum(input.splitChecksum)) {
    return fail("Split timestamp or checksum is invalid.");
  }
  if (!isObject(input.partitions) || !hasExactKeys(input.partitions, ["train", "validation", "test"])) {
    return fail("Split partitions must contain train, validation and test arrays only.");
  }

  const partitionByRecord = new Map<string, string>();
  const subjectPartition = new Map<string, string>();
  const itemByRecord = new Map(release.items.map((item) => [item.recordKey, item]));
  for (const partition of ["train", "validation", "test"] as const) {
    const keys = input.partitions[partition];
    if (!Array.isArray(keys) || keys.length === 0 || !keys.every(isId)) {
      return fail(`The ${partition} partition must be a non-empty array of record keys.`);
    }
    for (const key of keys) {
      if (!itemByRecord.has(key) || partitionByRecord.has(key)) {
        return fail("Partitions contain an unknown or duplicate record key.");
      }
      partitionByRecord.set(key, partition);
      const subjectKey = itemByRecord.get(key)!.subjectKey;
      const priorPartition = subjectPartition.get(subjectKey);
      if (priorPartition && priorPartition !== partition) {
        return fail("Participant-level leakage detected: a subject appears in multiple partitions.");
      }
      subjectPartition.set(subjectKey, partition);
    }
  }
  if (partitionByRecord.size !== release.items.length) {
    return fail("Partitions must assign every dataset record exactly once.");
  }

  return { success: true, data: input as unknown as SyntheticSplitManifest };
}

export function validateSyntheticEvaluationRun(
  input: unknown,
  release: SyntheticDatasetRelease,
  split: SyntheticSplitManifest,
): ContractResult<SyntheticEvaluationRun> {
  if (!isObject(input)) return fail("Evaluation run must be an object.");
  if (!hasExactKeys(input, [
    "schemaVersion", "kind", "dataOrigin", "runId", "taskId", "protocolVersion",
    "datasetReleaseId", "datasetManifestChecksum", "splitId", "splitChecksum",
    "model", "codeCommit", "dependencyLockChecksum", "preprocessingVersion",
    "configurationChecksum", "randomSeed", "startedAt", "completedAt", "metrics",
  ])) return fail("Evaluation run contains unsupported fields.");
  if (input.schemaVersion !== "1.0" || input.kind !== "evaluation_run" || input.dataOrigin !== "synthetic") {
    return fail("Only schema 1.0 synthetic evaluation runs are supported.");
  }
  if (![input.runId, input.taskId, input.protocolVersion].every(isId)) {
    return fail("Run, task and protocol identifiers are required.");
  }
  if (input.datasetReleaseId !== release.releaseId || input.datasetManifestChecksum !== release.manifestChecksum
    || input.splitId !== split.splitId || input.splitChecksum !== split.splitChecksum) {
    return fail("Evaluation run must reference the exact dataset release and split manifest.");
  }
  if (!isObject(input.model) || !hasExactKeys(input.model, ["artifactId", "artifactChecksum", "providerRevision"])
    || !isId(input.model.artifactId) || !isChecksum(input.model.artifactChecksum)
    || !isText(input.model.providerRevision, 128)) {
    return fail("Model artifact identity, checksum and provider revision are required.");
  }
  if (typeof input.codeCommit !== "string" || !COMMIT_PATTERN.test(input.codeCommit)
    || !isChecksum(input.dependencyLockChecksum) || !isText(input.preprocessingVersion, 100)
    || !isChecksum(input.configurationChecksum)) {
    return fail("Code, dependency, preprocessing or configuration lineage is invalid.");
  }
  if (!Number.isSafeInteger(input.randomSeed) || (input.randomSeed as number) < 0
    || !isIsoTimestamp(input.startedAt) || !isIsoTimestamp(input.completedAt)
    || Date.parse(input.completedAt) < Date.parse(input.startedAt)) {
    return fail("Run seed and chronological timestamps are invalid.");
  }
  if (!Array.isArray(input.metrics) || input.metrics.length === 0) {
    return fail("At least one evaluation metric is required.");
  }
  const metricNames = new Set<string>();
  for (const metric of input.metrics) {
    if (!isObject(metric) || !hasExactKeys(metric, ["name", "value", "denominator"])
      || !isText(metric.name, 80) || typeof metric.value !== "number" || !Number.isFinite(metric.value)
      || !Number.isSafeInteger(metric.denominator) || (metric.denominator as number) < 1) {
      return fail("Each metric requires a unique name, finite value and positive integer denominator.");
    }
    if (metricNames.has(metric.name)) return fail("Metric names must be unique within a run.");
    metricNames.add(metric.name);
  }

  return { success: true, data: input as unknown as SyntheticEvaluationRun };
}
