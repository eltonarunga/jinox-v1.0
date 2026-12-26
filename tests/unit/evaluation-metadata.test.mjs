import test from "node:test";
import assert from "node:assert/strict";
import {
  validateSyntheticDatasetRelease,
  validateSyntheticSplitManifest,
  validateSyntheticEvaluationRun,
} from "../../lib/evaluation/metadata.ts";

const checksum = `sha256:${"a".repeat(64)}`;
const checksumB = `sha256:${"b".repeat(64)}`;
const timestamp = "2026-12-26T09:00:00.000Z";

function releaseFixture() {
  const items = [
    { recordKey: "syn-record-001", subjectKey: "syn-subject-001", assetChecksum: checksum },
    { recordKey: "syn-record-002", subjectKey: "syn-subject-001", assetChecksum: checksumB },
    { recordKey: "syn-record-003", subjectKey: "syn-subject-002", assetChecksum: checksum },
    { recordKey: "syn-record-004", subjectKey: "syn-subject-002", assetChecksum: checksumB },
    { recordKey: "syn-record-005", subjectKey: "syn-subject-003", assetChecksum: checksum },
    { recordKey: "syn-record-006", subjectKey: "syn-subject-003", assetChecksum: checksumB },
  ];
  return {
    schemaVersion: "1.0",
    kind: "dataset_release",
    dataOrigin: "synthetic",
    datasetId: "dataset-demo",
    releaseId: "release-demo-v1",
    projectId: "project-demo",
    sourceStudyCode: "synthetic-study",
    modality: "panoramic_xray",
    generator: { name: "jinox-fixture-generator", version: "1.0.0" },
    createdAt: timestamp,
    recordCount: items.length,
    manifestChecksum: checksum,
    items,
  };
}

function splitFixture(release = releaseFixture()) {
  return {
    schemaVersion: "1.0",
    kind: "split_manifest",
    dataOrigin: "synthetic",
    splitId: "split-demo-v1",
    datasetReleaseId: release.releaseId,
    datasetManifestChecksum: release.manifestChecksum,
    algorithm: "syn-subject-grouped-deterministic",
    algorithmVersion: "1.0.0",
    seed: 42,
    createdAt: timestamp,
    splitChecksum: checksumB,
    partitions: {
      train: ["syn-record-001", "syn-record-002"],
      validation: ["syn-record-003", "syn-record-004"],
      test: ["syn-record-005", "syn-record-006"],
    },
  };
}

function evaluationFixture(release = releaseFixture(), split = splitFixture(release)) {
  return {
    schemaVersion: "1.0",
    kind: "evaluation_run",
    dataOrigin: "synthetic",
    runId: "run-demo-001",
    taskId: "task-demo-001",
    protocolVersion: "protocol-1.0",
    datasetReleaseId: release.releaseId,
    datasetManifestChecksum: release.manifestChecksum,
    splitId: split.splitId,
    splitChecksum: split.splitChecksum,
    model: {
      artifactId: "model-demo-v1",
      artifactChecksum: checksum,
      providerRevision: "local-test-provider-1",
    },
    codeCommit: "0123456789abcdef0123456789abcdef01234567",
    dependencyLockChecksum: checksumB,
    preprocessingVersion: "preprocess-1.0",
    configurationChecksum: checksum,
    randomSeed: 42,
    startedAt: timestamp,
    completedAt: "2026-12-26T09:05:00.000Z",
    metrics: [
      { name: "synthetic_accuracy", value: 0.75, denominator: 6 },
      { name: "synthetic_error_rate", value: 0.25, denominator: 6 },
    ],
  };
}

test("accepts a complete synthetic dataset release", () => {
  const result = validateSyntheticDatasetRelease(releaseFixture());
  assert.equal(result.success, true);
});

test("rejects real-data declarations, extra fields and duplicate record keys", () => {
  const realData = { ...releaseFixture(), dataOrigin: "research" };
  assert.equal(validateSyntheticDatasetRelease(realData).success, false);

  const withIdentifier = { ...releaseFixture(), patientName: "not-allowed" };
  assert.match(validateSyntheticDatasetRelease(withIdentifier).error, /unsupported fields/i);

  const duplicate = releaseFixture();
  duplicate.items[1].recordKey = duplicate.items[0].recordKey;
  assert.match(validateSyntheticDatasetRelease(duplicate).error, /unique/);

  const nonSyntheticKey = releaseFixture();
  nonSyntheticKey.items[0].subjectKey = "patient-123";
  assert.match(validateSyntheticDatasetRelease(nonSyntheticKey).error, /syn- prefix/);

});

test("requires manifest item count and valid checksums", () => {
  const wrongCount = { ...releaseFixture(), recordCount: 7 };
  assert.match(validateSyntheticDatasetRelease(wrongCount).error, /recordCount/);

  const badChecksum = { ...releaseFixture(), manifestChecksum: "not-a-checksum" };
  assert.match(validateSyntheticDatasetRelease(badChecksum).error, /SHA-256/);
});

test("accepts a complete split with syn-subject-level separation and exact coverage", () => {
  const release = releaseFixture();
  const validatedRelease = validateSyntheticDatasetRelease(release);
  assert.equal(validatedRelease.success, true);
  if (!validatedRelease.success) return;
  assert.equal(validateSyntheticSplitManifest(splitFixture(release), validatedRelease.data).success, true);
});

test("rejects participant leakage across train, validation and test", () => {
  const release = releaseFixture();
  release.items[2].subjectKey = "syn-subject-001";
  const split = splitFixture(release);
  const validatedRelease = validateSyntheticDatasetRelease(release);
  assert.equal(validatedRelease.success, true);
  if (!validatedRelease.success) return;
  assert.match(
    validateSyntheticSplitManifest(split, validatedRelease.data).error,
    /Participant-level leakage/,
  );
});

test("rejects split overlap, missing records and mismatched release checksums", () => {
  const release = releaseFixture();
  const validatedRelease = validateSyntheticDatasetRelease(release);
  assert.equal(validatedRelease.success, true);
  if (!validatedRelease.success) return;

  const overlap = splitFixture(release);
  overlap.partitions.test = ["syn-record-005", "syn-record-006", "syn-record-001"];
  assert.match(validateSyntheticSplitManifest(overlap, validatedRelease.data).error, /unknown or duplicate/);

  const missing = splitFixture(release);
  missing.partitions.test = ["syn-record-005"];
  assert.match(validateSyntheticSplitManifest(missing, validatedRelease.data).error, /every dataset record/);

  const mismatched = { ...splitFixture(release), datasetManifestChecksum: checksumB };
  assert.match(validateSyntheticSplitManifest(mismatched, validatedRelease.data).error, /exact dataset release/);
});

test("accepts an evaluation run tied to exact release, split, model and code lineage", () => {
  const release = releaseFixture();
  const split = splitFixture(release);
  const result = validateSyntheticEvaluationRun(evaluationFixture(release, split), release, split);
  assert.equal(result.success, true);
});

test("rejects evaluation lineage drift, invalid metrics and non-chronological runs", () => {
  const release = releaseFixture();
  const split = splitFixture(release);

  const wrongSplit = { ...evaluationFixture(release, split), splitChecksum: checksum };
  assert.match(validateSyntheticEvaluationRun(wrongSplit, release, split).error, /exact dataset release and split/);

  const duplicateMetric = evaluationFixture(release, split);
  duplicateMetric.metrics[1].name = duplicateMetric.metrics[0].name;
  assert.match(validateSyntheticEvaluationRun(duplicateMetric, release, split).error, /unique/);

  const invalidMetric = evaluationFixture(release, split);
  invalidMetric.metrics[0].value = Number.NaN;
  assert.match(validateSyntheticEvaluationRun(invalidMetric, release, split).error, /finite value/);

  const reversedDates = evaluationFixture(release, split);
  reversedDates.completedAt = "2026-12-26T08:00:00.000Z";
  assert.match(validateSyntheticEvaluationRun(reversedDates, release, split).error, /chronological timestamps/);

  const freeTextMetric = evaluationFixture(release, split);
  freeTextMetric.metrics[0].name = "patient name: synthetic example";
  assert.match(validateSyntheticEvaluationRun(freeTextMetric, release, split).error, /finite value/);

});
