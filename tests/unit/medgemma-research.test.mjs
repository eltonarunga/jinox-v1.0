import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMedGemmaResearchSmokeTestInput,
  MEDGEMMA_RESEARCH_ALLOWED_ROLES,
  MEDGEMMA_RESEARCH_SMOKE_TEST_SCENARIO,
} from "../../lib/ai/medgemma-research.ts";

test("research smoke test uses a fixed synthetic text fixture", () => {
  const input = buildMedGemmaResearchSmokeTestInput();
  assert.equal(typeof input.prompt, "string");
  assert.match(input.prompt, /synthetic software smoke test/i);
  assert.match(input.prompt, /not a patient case/i);
  assert.match(input.prompt, /must not be interpreted as clinical advice/i);
  assert.equal("imageDataUrl" in input, false);
});

test("smoke test scenario is explicit and project roles are restricted", () => {
  assert.equal(MEDGEMMA_RESEARCH_SMOKE_TEST_SCENARIO, "synthetic_text_smoke_test");
  assert.deepEqual([...MEDGEMMA_RESEARCH_ALLOWED_ROLES].sort(), [
    "owner",
    "principal_investigator",
    "researcher",
  ]);
  assert.equal(MEDGEMMA_RESEARCH_ALLOWED_ROLES.has("viewer"), false);
  assert.equal(MEDGEMMA_RESEARCH_ALLOWED_ROLES.has("reviewer"), false);
});
