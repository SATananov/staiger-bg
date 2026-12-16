import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { studioPersistenceEnabled } from "@/services/media/studio-version-persistence";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const { assetId } = await params;
  const machineId = request.nextUrl.searchParams.get("machineId") ?? "";
  const variant = request.nextUrl.searchParams.get("variant") ?? "thumbnail";
  const derivativeId = request.nextUrl.searchParams.get("derivativeId") ?? "";
  const scope = request.nextUrl.searchParams.get("scope");
  if (!UUID.test(assetId) || !UUID.test(machineId) || !["main", "thumbnail", "branded", "studio"].includes(variant) || (scope && scope !== "reusable")
    || (["branded","studio"].includes(variant) && !UUID.test(derivativeId)) || (!["branded","studio"].includes(variant) && derivativeId) || (variant === "studio" && !studioPersistenceEnabled())) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }
  let row: { storage_bucket: string; storage_key: string } | null = null;
  let lookupFailed = false;
  let service;
  try {
    service = createSupabaseServiceClient();
  } catch {
    return NextResponse.json({ error: "preview_unavailable" }, { status: 503, headers: noStore });
  }
  if (scope === "reusable") {
    if (variant !== "thumbnail") return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
    const { data: reusable, error: reusableError } = await access.context.client.rpc("phase083_list_reusable_machine_images", { p_machine_id: machineId });
    if (reusableError || !Array.isArray(reusable) || !reusable.some((item: { asset_id?: string }) => item.asset_id === assetId)) {
      return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
    }
    const { data: derivative, error: derivativeError } = await service.from("media_assets")
      .select("storage_bucket,storage_key")
      .eq("original_asset_id", assetId).eq("media_kind", "image").eq("variant_name", "thumbnail")
      .eq("storage_bucket", "machine-images").eq("mime_type", "image/webp").in("processing_status", ["review", "ready"])
      .is("deleted_at", null).maybeSingle();
    lookupFailed = Boolean(derivativeError);
    if (!lookupFailed && derivative) row = derivative;
  } else if (variant === "studio") {
    const {data,error}=await access.context.client.rpc("phase123b3_authorized_studio_preview",{p_machine_id:machineId,p_source_id:assetId,p_derivative_id:derivativeId}).maybeSingle();
    lookupFailed=Boolean(error);
    if(!lookupFailed&&data){const exact=data as unknown as {derivative_id:string;storage_bucket:string;storage_key:string};if(exact.derivative_id===derivativeId&&exact.storage_key.startsWith(`studio/${assetId}/`))row=exact;}
  } else if (variant === "branded") {
    const { data, error } = await access.context.client.rpc("phase121_authorized_branded_preview", {
      p_machine_id: machineId, p_source_id: assetId, p_derivative_id: derivativeId,
    }).maybeSingle();
    lookupFailed = Boolean(error);
    if (!lookupFailed && data) {
      const exact = data as unknown as { derivative_id: string; storage_bucket: string; storage_key: string };
      if (exact.derivative_id === derivativeId) row = exact;
    }
  } else {
    const { data, error } = await access.context.client.rpc("phase083_authorized_machine_image_preview", {
      p_machine_id: machineId, p_media_id: assetId, p_variant: variant,
    }).maybeSingle();
    lookupFailed = Boolean(error);
    if (!lookupFailed) row = data as { storage_bucket: string; storage_key: string } | null;
  }
  if (lookupFailed || !row || row.storage_bucket !== "machine-images" || row.storage_key.includes("..") || row.storage_key.startsWith("/")) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }
  let signed: { signedUrl: string } | null = null;
  let signingError: unknown = null;
  try {
    const result = await service.storage.from("machine-images").createSignedUrl(row.storage_key, 180);
    signed = result.data;
    signingError = result.error;
  } catch {
    return NextResponse.json({ error: "preview_unavailable" }, { status: 503, headers: noStore });
  }
  if (signingError || !signed?.signedUrl) return NextResponse.json({ error: "preview_unavailable" }, { status: 503, headers: noStore });
  return NextResponse.redirect(signed.signedUrl, { status: 302, headers: noStore });
}
