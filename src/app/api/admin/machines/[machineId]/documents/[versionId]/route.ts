import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" };

export async function GET(request: NextRequest, { params }: { params: Promise<{ machineId: string; versionId: string }> }) {
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers: noStore });
  const { machineId, versionId } = await params;
  if (!UUID.test(machineId) || !UUID.test(versionId)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const listingId=request.nextUrl.searchParams.get("listingId");
  const preview=request.nextUrl.searchParams.get("preview")==="1";
  if(listingId&&!UUID.test(listingId)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const { data, error } = listingId
    ? await access.context.client.rpc("phase084_authorized_listing_document_object", {p_machine_id:machineId,p_listing_id:listingId,p_version_id:versionId})
    : await access.context.client.rpc("phase084_authorized_document_object", { p_machine_id: machineId, p_version_id: versionId });
  const object = Array.isArray(data) ? data[0] : data;
  if (error || !object || !["machine-documents", "private-documents"].includes(object.bucket_id)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const { data: file, error: downloadError } = await createSupabaseServiceClient().storage.from(object.bucket_id).download(object.object_key);
  if (downloadError || !file) return NextResponse.json({ error: "document_unavailable" }, { status: 503, headers: noStore });
  const safeName = String(object.original_filename ?? "technical-document.pdf").replace(/[\r\n"\\]/g, "_");
  return new Response(file.stream(), { status: 200, headers: { ...noStore, "Content-Type": "application/pdf", "Content-Disposition": `${preview?"inline":"attachment"}; filename="${safeName}"`, "Content-Length": String(file.size) } });
}
