import { NextResponse } from "next/server";
import { getMedGemmaConfig } from "@/lib/ai/medgemma";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getMedGemmaConfig();

  return NextResponse.json(
    {
      provider: "medgemma",
      enabled: config.enabled,
      state: config.enabled
        ? "configured_gateway"
        : config.reason === "feature_disabled"
          ? "disabled"
          : "configuration_required",
      inferenceAvailable: false,
      clinicalUseEnabled: false,
      note: "The provider adapter is not exposed as a clinical inference endpoint. Research use remains gated by validation, governance, and human review.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
