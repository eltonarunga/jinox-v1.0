import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMedGemmaPayload,
  getMedGemmaConfig,
  runMedGemma,
} from "../../lib/ai/medgemma.ts";

test("MedGemma remains disabled unless explicitly enabled", () => {
  assert.deepEqual(getMedGemmaConfig({
    MEDGEMMA_API_URL: "https://model.example/v1/chat/completions",
    MEDGEMMA_MODEL_ID: "google/medgemma-2-E4B-it",
  }), { enabled: false, reason: "feature_disabled" });
});

test("enabled MedGemma requires a valid gateway and model id", () => {
  assert.deepEqual(getMedGemmaConfig({
    MEDGEMMA_ENABLED: "true",
    MEDGEMMA_API_URL: "not a url",
    MEDGEMMA_MODEL_ID: "medgemma",
  }), { enabled: false, reason: "missing_configuration" });

  assert.deepEqual(getMedGemmaConfig({
    MEDGEMMA_ENABLED: "true",
    MEDGEMMA_API_URL: "https://model.example/v1/chat/completions",
  }), { enabled: false, reason: "missing_configuration" });
});

test("rejects insecure remote gateways and embedded URL credentials", () => {
  assert.equal(getMedGemmaConfig({
    MEDGEMMA_ENABLED: "true",
    MEDGEMMA_API_URL: "http://model.example/v1/chat/completions",
    MEDGEMMA_MODEL_ID: "medgemma",
  }).enabled, false);

  assert.equal(getMedGemmaConfig({
    MEDGEMMA_ENABLED: "true",
    MEDGEMMA_API_URL: "https://user:secret@model.example/v1/chat/completions",
    MEDGEMMA_MODEL_ID: "medgemma",
  }).enabled, false);
});

test("accepts a configured HTTPS gateway without exposing credentials", () => {
  assert.deepEqual(getMedGemmaConfig({
    MEDGEMMA_ENABLED: "true",
    MEDGEMMA_API_URL: "https://model.example/v1/chat/completions",
    MEDGEMMA_MODEL_ID: "google/medgemma-2-E4B-it",
    MEDGEMMA_API_KEY: "secret",
  }), {
    enabled: true,
    apiUrl: "https://model.example/v1/chat/completions",
    model: "google/medgemma-2-E4B-it",
    apiKey: "secret",
  });
});

test("builds a text-only multimodal chat payload", () => {
  const payload = buildMedGemmaPayload({ prompt: "Summarize this synthetic research note." }, "medgemma-test");
  assert.equal(payload.model, "medgemma-test");
  assert.equal(payload.stream, false);
  assert.equal(payload.temperature, 0);
  assert.equal(payload.messages[1].content[0].text, "Summarize this synthetic research note.");
});

test("accepts only bounded PNG, JPEG, or WebP data URLs", () => {
  const payload = buildMedGemmaPayload({
    prompt: "Describe the image for a research annotation task.",
    imageDataUrl: "data:image/png;base64,aGVsbG8=",
  }, "medgemma-test");
  assert.equal(payload.messages[1].content[1].type, "image_url");

  assert.throws(() => buildMedGemmaPayload({
    prompt: "Review image",
    imageDataUrl: "https://example.com/image.png",
  }, "medgemma-test"), /PNG, JPEG, or WebP/);
});

test("rejects empty and oversized prompts", () => {
  assert.throws(() => buildMedGemmaPayload({ prompt: " " }, "medgemma-test"), /Prompt must/);
  assert.throws(() => buildMedGemmaPayload({ prompt: "x".repeat(12_001) }, "medgemma-test"), /Prompt must/);
});


test("MedGemma gateway requests reject redirects", async () => {
  const originalFetch = globalThis.fetch;
  let observedRedirectMode;
  globalThis.fetch = async (_url, options) => {
    observedRedirectMode = options.redirect;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "Synthetic research summary." } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const result = await runMedGemma(
      { prompt: "Summarize this synthetic research note." },
      {
        MEDGEMMA_ENABLED: "true",
        MEDGEMMA_API_URL: "https://model.example/v1/chat/completions",
        MEDGEMMA_MODEL_ID: "medgemma-test",
      },
    );
    assert.equal(observedRedirectMode, "error");
    assert.equal(result.text, "Synthetic research summary.");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
