import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/research-auth";
import {
  inspectQuarantineUpload,
  QUARANTINE_BUCKET,
  QUARANTINE_MAX_BYTES,
  quarantineIntakeEnabled,
  quarantineObjectPath,
} from "@/lib/intake/quarantine-intake";
import { getServiceRoleClient } from "@/lib/supabase/service-role";
import { getSupabaseCookieClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function declaredExtension(filename: string): string {
  const index = filename.lastIndexOf(".");
  return index >= 0 ? filename.slice(index).toLowerCase() : "";
}

export async function POST(request: Request) {
  if (!quarantineIntakeEnabled()) {
    return jsonError("Quarantine intake is disabled.", 503);
  }

  const supabase = await getSupabaseCookieClient();
  if (!supabase) return jsonError("Supabase environment is not configured.", 500);

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return jsonError("Authentication required.", 401);

  const storage = getServiceRoleClient();
  if (!storage) return jsonError("Quarantine storage is not configured.", 503);

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return jsonError("Quarantine intake requires multipart form data.", 415);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Quarantine intake payload could not be read.", 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return jsonError("A single file field is required.", 400);
  }
  if (file.size <= 0 || file.size > QUARANTINE_MAX_BYTES) {
    return jsonError("File is empty or exceeds the quarantine size limit.", 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspection = inspectQuarantineUpload({
    bytes,
    declaredExtension: declaredExtension(file.name),
  });

  if (inspection.decision === "reject") {
    return NextResponse.json(
      {
        decision: "reject",
        reasons: inspection.reasons,
        detectedKind: inspection.detectedKind,
        promotion: false,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const objectId = randomUUID();
  const path = quarantineObjectPath(auth.user.id, objectId);
  const { error: uploadError } = await storage.storage
    .from(QUARANTINE_BUCKET)
    .upload(path, bytes, {
      contentType: "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    return jsonError("The inspected file could not be stored in quarantine.", 503);
  }

  return NextResponse.json(
    {
      decision: "quarantine",
      objectId,
      detectedKind: inspection.detectedKind,
      promotion: false,
    },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  );
}
