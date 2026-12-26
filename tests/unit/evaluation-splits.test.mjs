import test from "node:test";
import assert from "node:assert/strict";
import { createSyntheticSplitManifest } from "../../lib/evaluation/splits.ts";
import { validateSyntheticDatasetRelease } from "../../lib/evaluation/metadata.ts";

const checksum = `sha256:${"c".repeat(64)}`;
const timestamp = "2026-12-26T09:00:00.000Z";

function releaseFixture() {
  const items = [];
  for (let subject = 1; subject <= 6; subject += 1) {
    for (let image = 1; image <= 2; image += 1) {
      items.push({
        recordKey: `syn-record-${String((subject - 1) * 2 + image).padStart(3, "0")}`,
        subjectKey: `syn-subject-${String(subject).padStart(3, "0")}`,
        assetChecksum: checksum,
      });
    }
  }
  return {
    schemaVersion: "1.0",
    kind: "dataset_release",
    dataOrigin: "synthetic",
    datasetId: "dataset-demo",
    releaseId: "release-demo-v1",
    projectId: "project-demo",
    sourceStudyCode: "synthetic-study",
    modality: "panoramic_xray",
    generator: { name: "fixture-generator", version: "1.0.0" },
    createdAt: timestamp,
    recordCount: items.length,
    manifestChecksum: checksum,
    items,
  };
}

const options = {
  splitId: "split-demo-v1",
  algorithmVersion: "1.0.0",
  seed: 42,
  createdAt: timestamp,
};

test("creates a deterministic split manifest with a verifiable checksum", () => {
  const release = releaseFixture();
  const first = createSyntheticSplitManifest(release, options);
  const second = createSyntheticSplitManifest(release, options);
  assert.equal(first.success, true);
  assert.equal(second.success, true);
  if (!first.success || !second.success) return;
  assert.deepEqual(first.data, second.data);
  assert.match(first.data.splitChecksum, /^sha256:[a-f0-9]{64}$/);
  assert.equal(validateSyntheticDatasetRelease(release).success, true);
});

test("keeps every synthetic subject entirely within one partition", () => {
  const result = createSyntheticSplitManifest(releaseFixture(), options);
  assert.equal(result.success, true);
  if (!result.success) return;

  const partitionByRecord = new Map();
  for (const [partition, keys] of Object.entries(result.data.partitions)) {
    for (const key of keys) partitionByRecord.set(key, partition);
  }
  const subjectPartitions = new Map();
  for (const item of releaseFixture().items) {
    const partition = partitionByRecord.get(item.recordKey);
    const previous = subjectPartitions.get(item.subjectKey);
    assert.ok(!previous || previous === partition);
    subjectPartitions.set(item.subjectKey, partition);
  }
  assert.equal(partitionByRecord.size, 12);
  assert.ok(result.data.partitions.train.length > 0);
  assert.ok(result.data.partitions.validation.length > 0);
  assert.ok(result.data.partitions.test.length > 0);
});

test("changes assignments when the seed changes and respects valid custom ratios", () => {
  const release = releaseFixture();
  const first = createSyntheticSplitManifest(release, options);
  const second = createSyntheticSplitManifest(release, { ...options, seed: 43 });
  assert.equal(first.success, true);
  assert.equal(second.success, true);
  if (!first.success || !second.success) return;
  assert.notDeepEqual(first.data.partitions, second.data.partitions);

  const custom = createSyntheticSplitManifest(release, {
    ...options,
    ratios: { train: 0.5, validation: 0.25, test: 0.25 },
  });
  assert.equal(custom.success, true);
});

test("rejects invalid ratios, out-of-range seeds and too few subjects", () => {
  const release = releaseFixture();
  assert.match(
    createSyntheticSplitManifest(release, {
      ...options,
      ratios: { train: 0.7, validation: 0.2, test: 0.2 },
    }).error,
    /sum to 1/,
  );
  assert.match(
    createSyntheticSplitManifest(release, { ...options, seed: 0x1_0000_0000 }).error,
    /Seed must/,
  );

  const tooFewSubjects = {
    ...release,
    items: release.items.map((item) => ({ ...item, subjectKey: "syn-subject-only" })),
  };
  assert.match(
    createSyntheticSplitManifest(tooFewSubjects, options).error,
    /At least three synthetic subjects/,
  );
});

test("rejects invalid release metadata and timestamps", () => {
  const invalidRelease = { ...releaseFixture(), dataOrigin: "research" };
  assert.equal(createSyntheticSplitManifest(invalidRelease, options).success, false);
  assert.match(
    createSyntheticSplitManifest(releaseFixture(), { ...options, createdAt: "not-a-date" }).error,
    /timestamp|createdAt/i,
  );
});
