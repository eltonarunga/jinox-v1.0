import { NextResponse } from "next/server";
import { getMedGemmaConfig } from "@/lib/ai/medgemma";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getMedGemmaConfig();
  const researchSmokeTestRouteEnabled =
    config.enabled && process.env.MEDGEMMA_RESEARCH_SMOKE_TEST_ENABLED === "true";

  return NextResponse.json(
    {
      provider: "medgemma",
      enabled: config.enabled,
      state: config.enabled
        ? "configured_gateway"
        : config.reason === "feature_disabled"
          ? "disabled"
          : "configuration_required",
      researchSmokeTestRouteEnabled,
      inferenceAvailable: false,
      clinicalUseEnabled: false,
      note: "This endpoint reports configuration only; it does not contact the gateway or verify model inference. The separate research smoke-test route is synthetic-only and requires project authorization.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
