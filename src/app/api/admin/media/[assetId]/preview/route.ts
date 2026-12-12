import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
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
  if (!UUID.test(assetId) || !UUID.test(machineId) || !["main", "thumbnail"].includes(variant)) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }
  const { data, error } = await access.context.client.rpc("phase083_authorized_machine_image_preview", {
    p_machine_id: machineId, p_media_id: assetId, p_variant: variant,
  }).maybeSingle();
  const row = data as { storage_bucket: string; storage_key: string } | null;
  if (error || !row || row.storage_bucket !== "machine-images" || row.storage_key.includes("..") || row.storage_key.startsWith("/")) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }
  const { data: signed, error: signingError } = await createSupabaseServiceClient()
    .storage.from("machine-images").createSignedUrl(row.storage_key, 180);
  if (signingError || !signed?.signedUrl) return NextResponse.json({ error: "preview_unavailable" }, { status: 503, headers: noStore });
  return NextResponse.redirect(signed.signedUrl, { status: 302, headers: noStore });
}
