import { NextResponse } from "next/server";
import { jsonError } from "@/lib/research-auth";
import { getSupabaseCookieClient } from "@/lib/supabase/server";
import { getServiceRoleClient } from "@/lib/supabase/service-role";
import { isAssetId, previewContentType } from "@/lib/storage/asset-preview";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await context.params;
  if (!isAssetId(assetId)) return jsonError("Asset preview is unavailable.", 404);

  const supabase = await getSupabaseCookieClient();
  if (!supabase) return jsonError("Supabase environment is not configured.", 500);

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) return jsonError("Authentication required.", 401);

  const { data: asset, error: assetError } = await supabase
    .from("clinical_assets")
    .select("id,storage_path,content_type,status")
    .eq("id", assetId)
    .maybeSingle();

  if (assetError || !asset?.storage_path) {
    return jsonError("Asset preview is unavailable.", 404);
  }

  const storage = getServiceRoleClient();
  if (!storage) return jsonError("Private preview is not configured.", 503);

  const { data: file, error: downloadError } = await storage.storage
    .from("jinox-clinical-assets")
    .download(asset.storage_path);

  if (downloadError || !file) {
    return jsonError("Asset preview is unavailable.", 404);
  }

  return new NextResponse(file, {
    status: 200,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": previewContentType(asset.content_type),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
