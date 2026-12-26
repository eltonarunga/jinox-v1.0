import { createHash } from "node:crypto";
import {
  validateSyntheticDatasetRelease,
  validateSyntheticSplitManifest,
  type ContractResult,
  type SyntheticDatasetRelease,
  type SyntheticSplitManifest,
} from "@/lib/evaluation/metadata";

export type SyntheticSplitRatios = {
  train: number;
  validation: number;
  test: number;
};

export type SyntheticSplitOptions = {
  splitId: string;
  algorithmVersion: string;
  seed: number;
  createdAt: string;
  ratios?: SyntheticSplitRatios;
};

const DEFAULT_RATIOS: SyntheticSplitRatios = {
  train: 0.7,
  validation: 0.15,
  test: 0.15,
};

const ALGORITHM = "subject-grouped-greedy-v1";

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record).sort().map((key) => [key, canonicalize(record[key])]),
    );
  }
  return value;
}

function checksum(value: unknown): string {
  return `sha256:${createHash("sha256").update(JSON.stringify(canonicalize(value))).digest("hex")}`;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(values: T[], seed: number): T[] {
  const result = [...values];
  const random = seededRandom(seed);
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

function validRatios(ratios: SyntheticSplitRatios): boolean {
  const values = [ratios.train, ratios.validation, ratios.test];
  return values.every((value) => Number.isFinite(value) && value > 0 && value < 1)
    && Math.abs(values.reduce((sum, value) => sum + value, 0) - 1) < 1e-9;
}

/**
 * Builds a deterministic subject-grouped split for synthetic release metadata.
 * It does not read source files, infer identities, or persist split artifacts.
 */
export function createSyntheticSplitManifest(
  input: SyntheticDatasetRelease,
  options: SyntheticSplitOptions,
): ContractResult<SyntheticSplitManifest> {
  const releaseResult = validateSyntheticDatasetRelease(input);
  if (!releaseResult.success) return releaseResult;

  const ratios = options.ratios ?? DEFAULT_RATIOS;
  if (!validRatios(ratios)) {
    return { success: false, error: "Split ratios must be positive and sum to 1." };
  }
  if (!Number.isSafeInteger(options.seed) || options.seed < 0 || options.seed > 0xffffffff) {
    return { success: false, error: "Seed must be an integer between 0 and 4,294,967,295." };
  }

  const groups = new Map<string, typeof input.items>();
  for (const item of input.items) {
    const group = groups.get(item.subjectKey) ?? [];
    group.push(item);
    groups.set(item.subjectKey, group);
  }
  if (groups.size < 3) {
    return { success: false, error: "At least three synthetic subjects are required for three partitions." };
  }

  const orderedGroups = shuffle([...groups.entries()], options.seed)
    .sort((left, right) => right[1].length - left[1].length);
  const partitionNames = ["train", "validation", "test"] as const;
  const targetCounts = {
    train: input.recordCount * ratios.train,
    validation: input.recordCount * ratios.validation,
    test: input.recordCount * ratios.test,
  };
  const assignedCounts = { train: 0, validation: 0, test: 0 };
  const assigned: Record<(typeof partitionNames)[number], string[]> = {
    train: [],
    validation: [],
    test: [],
  };

  orderedGroups.forEach(([subjectKey, records], index) => {
    const partition = index < partitionNames.length
      ? partitionNames[index]
      : partitionNames.reduce((best, candidate) =>
          targetCounts[candidate] - assignedCounts[candidate]
            > targetCounts[best] - assignedCounts[best] ? candidate : best,
        "train");
    assigned[partition].push(...records.map((record) => record.recordKey));
    assignedCounts[partition] += records.length;
  });

  for (const partition of partitionNames) assigned[partition].sort();

  const manifestWithoutChecksum = {
    schemaVersion: "1.0" as const,
    kind: "split_manifest" as const,
    dataOrigin: "synthetic" as const,
    splitId: options.splitId,
    datasetReleaseId: input.releaseId,
    datasetManifestChecksum: input.manifestChecksum,
    algorithm: ALGORITHM,
    algorithmVersion: options.algorithmVersion,
    seed: options.seed,
    createdAt: options.createdAt,
    partitions: assigned,
  };
  const manifest: SyntheticSplitManifest = {
    ...manifestWithoutChecksum,
    splitChecksum: checksum(manifestWithoutChecksum),
  };

  return validateSyntheticSplitManifest(manifest, releaseResult.data);
}
