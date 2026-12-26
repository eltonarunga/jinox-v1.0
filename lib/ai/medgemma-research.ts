/**
 * Fixed, non-clinical smoke-test fixture.
 *
 * The caller cannot submit arbitrary prompts or images through this workflow.
 * Keep this fixture synthetic and free of patient or identifying information.
 */
export const MEDGEMMA_RESEARCH_SMOKE_TEST_SCENARIO = "synthetic_text_smoke_test" as const;

export const MEDGEMMA_RESEARCH_ALLOWED_ROLES = new Set([
  "owner",
  "principal_investigator",
  "researcher",
]);

export function buildMedGemmaResearchSmokeTestInput() {
  return {
    prompt: [
      "This is a synthetic software smoke test, not a patient case and not clinical evidence.",
      "Synthetic research note: A fictional dataset contains 120 generated records describing",
      "general oral-health survey themes. The generated summary reports that participants",
      "commonly requested clearer preventive-care information. No real people, images,",
      "diagnoses, treatments, or patient records are represented.",
      "",
      "Task: Summarize the synthetic note in two concise sentences. Explicitly state that",
      "the input is synthetic and that the output must not be interpreted as clinical advice.",
    ].join(" "),
  };
}
