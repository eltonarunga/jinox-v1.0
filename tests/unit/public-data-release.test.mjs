import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { isPublicAggregateDataReleaseEnabled } from "../../lib/supabase/public-data-release.ts";

const originalValue = process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED;

afterEach(() => {
  if (originalValue === undefined) {
    delete process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED;
  } else {
    process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED = originalValue;
  }
});

test("public aggregate reads are disabled when the flag is absent", () => {
  delete process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED;
  assert.equal(isPublicAggregateDataReleaseEnabled(), false);
});

test("public aggregate reads require the exact explicit true value", () => {
  for (const value of ["", "false", "TRUE", "1", "yes", " true "]) {
    process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED = value;
    assert.equal(isPublicAggregateDataReleaseEnabled(), false, value);
  }

  process.env.JINOX_PUBLIC_AGGREGATE_READS_ENABLED = "true";
  assert.equal(isPublicAggregateDataReleaseEnabled(), true);
});
