import { NextRequest, NextResponse } from "next/server";
import { getResearchContext, isResearchContext, jsonError } from "@/lib/research-auth";
import { readJsonBody } from "@/lib/api/read-json";
import { runMedGemma } from "@/lib/ai/medgemma";
import {
  buildMedGemmaResearchSmokeTestInput,
  MEDGEMMA_RESEARCH_ALLOWED_ROLES,
  MEDGEMMA_RESEARCH_SMOKE_TEST_SCENARIO,
} from "@/lib/ai/medgemma-research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const context = await getResearchContext(request);
  if (!isResearchContext(context)) return context;

  if (process.env.MEDGEMMA_RESEARCH_SMOKE_TEST_ENABLED !== "true") {
    return jsonError("Research smoke testing is not enabled for this deployment.", 503);
  }

  const bodyResult = await readJsonBody(request, 4_096);
  if (!bodyResult.success) return jsonError(bodyResult.message, bodyResult.status);

  const body = bodyResult.value;
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "projectId" && key !== "scenario")
  ) {
    return jsonError("Request must contain only projectId and scenario.", 400);
  }

  const { projectId, scenario } = body as Record<string, unknown>;
  if (typeof projectId !== "string" || !UUID_PATTERN.test(projectId)) {
    return jsonError("A valid research project ID is required.", 400);
  }
  if (scenario !== MEDGEMMA_RESEARCH_SMOKE_TEST_SCENARIO) {
    return jsonError("Unsupported research smoke-test scenario.", 400);
  }

  // The membership lookup uses the caller's JWT and therefore remains subject to RLS.
  const { data: membership, error: membershipError } = await context.supabase
    .from("research_project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", context.userId)
    .maybeSingle();

  if (membershipError || !membership) {
    return jsonError("You do not have access to this research project.", 403);
  }
  if (!MEDGEMMA_RESEARCH_ALLOWED_ROLES.has(membership.role)) {
    return jsonError("Your project role cannot run research model evaluations.", 403);
  }

  try {
    const result = await runMedGemma(buildMedGemmaResearchSmokeTestInput());
    return NextResponse.json(
      {
        provider: "medgemma",
        mode: "synthetic_research_smoke_test",
        projectId,
        model: result.model,
        output: result.text,
        persisted: false,
        clinicalUseEnabled: false,
        note: "Synthetic software test only. Output is not clinical evidence or advice.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // Do not return provider internals, credentials, or request contents to clients.
    return jsonError("MedGemma research gateway request failed.", 502);
  }
}
