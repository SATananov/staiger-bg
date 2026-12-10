import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { createSupabaseMediaServices } from "@/services/media/supabase-adapter.ts";
import { ingestMedia } from "@/services/media/service.ts";
import type { MediaKind } from "@/services/media/types.ts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const responseHeaders = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
const kindByEntity: Record<string, MediaKind> = { machine: "image", category: "category", company: "company", project: "project", document: "document", private_document: "private_document" };
const tableByEntity: Record<string, "machines" | "categories" | "company_profile" | "projects" | "listings"> = {
  machine: "machines", category: "categories", company: "company_profile", project: "projects", document: "listings", private_document: "listings",
};

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (origin !== request.nextUrl.origin || (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403, headers: responseHeaders });
  }
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > 27 * 1024 * 1024) return NextResponse.json({ error: "file_too_large" }, { status: 413, headers: responseHeaders });
  const access = await requireRequestAccess("media:manage");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers: responseHeaders });
  try {
    const form = await request.formData();
    const file = form.get("file");
    const entityType = String(form.get("entityType") ?? "");
    const entityId = String(form.get("entityId") ?? "");
    if (!(file instanceof File) || file.size < 1 || file.size > 25 * 1024 * 1024 || !kindByEntity[entityType] || !UUID.test(entityId)) {
      return NextResponse.json({ error: "invalid_media_request" }, { status: 400, headers: responseHeaders });
    }
    if (entityType === "private_document" && !access.context.roles.includes("owner")) {
      return NextResponse.json({ error: "forbidden" }, { status: 403, headers: responseHeaders });
    }
    const table = tableByEntity[entityType];
    const { data: entity, error: entityError } = await access.context.client.from(table)
      .select("id").eq("id", entityId).maybeSingle();
    if (entityError) return NextResponse.json({ error: "authorization_unavailable" }, { status: 503, headers: responseHeaders });
    if (!entity) return NextResponse.json({ error: "entity_not_found" }, { status: 404, headers: responseHeaders });

    const serviceClient = createSupabaseServiceClient();
    const services = createSupabaseMediaServices({ requestClient: access.context.client, serviceClient });
    const result = await ingestMedia({
      services,
      entityId,
      mediaKind: kindByEntity[entityType],
      bytes: Buffer.from(await file.arrayBuffer()),
      originalFilename: file.name,
      declaredMimeType: file.type,
      provenance: { source: "phase06_staff_upload", uploaded_by: access.context.userId, entity_kind: entityType, entity_id: entityId },
    });
    const { error: attachError } = await access.context.client.rpc("phase06_attach_media", {
      p_entity_kind: entityType,
      p_entity_id: entityId,
      p_media_id: result.source.id,
    });
    if (attachError) {
      return NextResponse.json({ status: "stored_for_review", assetId: result.source.id }, { status: 202, headers: responseHeaders });
    }
    return NextResponse.json({ status: "awaiting_review", assetId: result.source.id, derivativeIds: result.derivatives.map((item) => item.id) }, { status: 201, headers: responseHeaders });
  } catch {
    return NextResponse.json({ error: "media_processing_failed" }, { status: 422, headers: responseHeaders });
  }
}
