/**
 * Server-side MedGemma gateway adapter.
 *
 * This module is deliberately not exposed through a public inference route.
 * It provides a narrow integration seam for a separately secured model
 * deployment. Keep prompts, images, credentials, and provider responses out
 * of application logs.
 */

export type MedGemmaEnvironment = Record<string, string | undefined>;

export type MedGemmaConfigResult =
  | { enabled: false; reason: "feature_disabled" | "missing_configuration" }
  | {
      enabled: true;
      apiUrl: string;
      model: string;
      apiKey: string | null;
    };

export type MedGemmaInput = {
  prompt: string;
  imageDataUrl?: string;
};

export type MedGemmaResult = {
  text: string;
  model: string;
};

const MAX_PROMPT_LENGTH = 12_000;
const MAX_IMAGE_DATA_URL_LENGTH = 12 * 1024 * 1024;
const IMAGE_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export function getMedGemmaConfig(
  env: MedGemmaEnvironment = process.env,
): MedGemmaConfigResult {
  if (env.MEDGEMMA_ENABLED !== "true") {
    return { enabled: false, reason: "feature_disabled" };
  }

  const apiUrl = env.MEDGEMMA_API_URL?.trim() ?? "";
  const model = env.MEDGEMMA_MODEL_ID?.trim() ?? "";
  if (!apiUrl || !model) {
    return { enabled: false, reason: "missing_configuration" };
  }

  let parsed: URL;
  try {
    parsed = new URL(apiUrl);
  } catch {
    return { enabled: false, reason: "missing_configuration" };
  }

  const localHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.username || parsed.password || (parsed.protocol !== "https:" && !(localHost && parsed.protocol === "http:"))) {
    return { enabled: false, reason: "missing_configuration" };
  }

  return {
    enabled: true,
    apiUrl: parsed.toString(),
    model,
    apiKey: env.MEDGEMMA_API_KEY?.trim() || null,
  };
}

export function buildMedGemmaPayload(input: MedGemmaInput, model: string) {
  const prompt = input.prompt.trim();
  if (!prompt || prompt.length > MAX_PROMPT_LENGTH) {
    throw new Error("Prompt must contain 1–12000 characters.");
  }

  const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
  if (input.imageDataUrl) {
    if (input.imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new Error("Image payload exceeds the allowed size.");
    }
    if (!IMAGE_DATA_URL_PATTERN.test(input.imageDataUrl)) {
      throw new Error("Image must be a PNG, JPEG, or WebP base64 data URL.");
    }
    content.push({
      type: "image_url",
      image_url: { url: input.imageDataUrl },
    });
  }

  return {
    model,
    messages: [
      {
        role: "system",
        content:
          "You are assisting a governed oral-health research workflow. Treat supplied material as research input, state uncertainty, do not invent findings or citations, and do not provide autonomous clinical decisions. Your output is preliminary and requires qualified human review.",
      },
      { role: "user", content },
    ],
    temperature: 0,
    stream: false,
  };
}

/**
 * Calls a trusted, operator-configured OpenAI-compatible MedGemma gateway.
 * The gateway URL is deployment configuration, never user input.
 */
export async function runMedGemma(
  input: MedGemmaInput,
  env: MedGemmaEnvironment = process.env,
): Promise<MedGemmaResult> {
  const config = getMedGemmaConfig(env);
  if (!config.enabled) {
    throw new Error("MedGemma is not enabled or is not fully configured.");
  }

  const payload = buildMedGemmaPayload(input, config.model);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  let response: Response;
  try {
    response = await fetch(config.apiUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
      // Never forward research payloads or credentials across redirects.
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new Error("MedGemma gateway could not be reached.");
  }

  if (!response.ok) {
    throw new Error("MedGemma gateway returned an unsuccessful response.");
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error("MedGemma gateway returned an invalid response.");
  }

  if (!result || typeof result !== "object") {
    throw new Error("MedGemma gateway returned an invalid response.");
  }

  const choices = (result as { choices?: unknown }).choices;
  const first = Array.isArray(choices) ? choices[0] : null;
  const message = first && typeof first === "object"
    ? (first as { message?: unknown }).message
    : null;
  const text = message && typeof message === "object"
    ? (message as { content?: unknown }).content
    : null;

  if (typeof text !== "string" || !text.trim()) {
    throw new Error("MedGemma gateway response did not contain text output.");
  }

  return { text: text.trim(), model: config.model };
}
