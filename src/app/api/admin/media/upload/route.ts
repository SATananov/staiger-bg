import {machineAllowed} from "@/app/admin/staff/machine-access-check";
import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { createSupabaseMediaServices } from "@/services/media/supabase-adapter.ts";
import { ingestMedia } from "@/services/media/service.ts";
import { MediaProcessingError } from "@/services/media/service.ts";
import { MediaValidationError, validateMediaFile } from "@/services/media/validation.ts";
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
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers: responseHeaders });
  try {
    const form = await request.formData();
    const file = form.get("file");
    const entityType = String(form.get("entityType") ?? "");
    const entityId = String(form.get("entityId") ?? "");
    if(entityType==="machine" && (!await machineAllowed(access.context,"read") || !await machineAllowed(access.context,"media"))) return NextResponse.json({error:"Access denied"},{status:403});
    if (!(file instanceof File) || file.size < 1 || file.size > (entityType === "machine" ? 20 : 25) * 1024 * 1024 || !kindByEntity[entityType] || !UUID.test(entityId)) {
      return NextResponse.json({ error: "invalid_media_request" }, { status: 400, headers: responseHeaders });
    }
    if (entityType !== "machine" && !access.context.roles.some((role) => role === "owner" || role === "admin")) {
      return NextResponse.json({ error: "forbidden" }, { status: 403, headers: responseHeaders });
    }
    if (entityType === "private_document" && !access.context.roles.includes("owner")) {
      return NextResponse.json({ error: "forbidden" }, { status: 403, headers: responseHeaders });
    }
    const table = tableByEntity[entityType];
    const { data: entity, error: entityError } = await access.context.client.from(table)
      .select(entityType === "machine" ? "id,row_version,publication_status,deleted_at" : "id").eq("id", entityId).maybeSingle();
    if (entityError) return NextResponse.json({ error: "authorization_unavailable" }, { status: 503, headers: responseHeaders });
    if (!entity) return NextResponse.json({ error: "entity_not_found" }, { status: 404, headers: responseHeaders });

    let expectedVersion: number | null = null;
    if (entityType === "machine") {
      const machine = entity as unknown as { row_version: number; publication_status: string; deleted_at: string | null };
      if (machine.deleted_at || machine.publication_status !== "draft") return NextResponse.json({ error: "revision_required" }, { status: 409, headers: responseHeaders });
      expectedVersion = machine.row_version;
    } else if (entityType === "document" || entityType === "private_document") {
      const { data: listing, error: listingError } = await access.context.client.from("listings")
        .select("machine_id").eq("id", entityId).maybeSingle();
      if (listingError) return NextResponse.json({ error: "authorization_unavailable" }, { status: 503, headers: responseHeaders });
      if (!listing) return NextResponse.json({ error: "entity_not_found" }, { status: 404, headers: responseHeaders });
      const { data: machine, error: machineError } = await access.context.client.from("machines")
        .select("row_version,publication_status,deleted_at").eq("id", listing.machine_id).maybeSingle();
      if (machineError) return NextResponse.json({ error: "authorization_unavailable" }, { status: 503, headers: responseHeaders });
      if (!machine) return NextResponse.json({ error: "entity_not_found" }, { status: 404, headers: responseHeaders });
      if (machine.deleted_at || machine.publication_status !== "draft") return NextResponse.json({ error: "revision_required" }, { status: 409, headers: responseHeaders });
      expectedVersion = machine.row_version;
    }

    if (entityType === "machine") {
      let validated;
      try {
        validated = await validateMediaFile({ bytes: Buffer.from(await file.arrayBuffer()), originalFilename: file.name, declaredMimeType: file.type, mediaKind: "image" });
      } catch (error) {
        if (error instanceof MediaValidationError) {
          const unsupported = /unsupported|supported image/i.test(error.message);
          return NextResponse.json({ error: unsupported ? "unsupported_media_format" : "invalid_image", message: error.message }, { status: 422, headers: responseHeaders });
        }
        throw error;
      }
      const { data: duplicate, error: duplicateError } = await access.context.client.rpc("phase083_find_reusable_image_by_hash", {
        p_machine_id: entityId, p_sha256: validated.sha256,
      });
      if (duplicateError) return NextResponse.json({ error: "duplicate_check_unavailable" }, { status: 503, headers: responseHeaders });
      if (typeof duplicate === "string" && UUID.test(duplicate)) {
        const { error: reuseError } = await access.context.client.rpc("phase083_attach_machine_image", {
          p_machine_id: entityId, p_media_id: duplicate, p_expected_version: expectedVersion,
        });
        if (reuseError) return NextResponse.json({ error: reuseError.code === "40001" ? "conflict" : "association_failed" }, { status: reuseError.code === "40001" ? 409 : 422, headers: responseHeaders });
        return NextResponse.json({ status: "reused", assetId: duplicate }, { status: 200, headers: responseHeaders });
      }
    }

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
    const { error: attachError } = entityType === "machine"
      ? await access.context.client.rpc("phase083_attach_machine_image", { p_machine_id: entityId, p_media_id: result.source.id, p_expected_version: expectedVersion })
      : await access.context.client.rpc("phase081_attach_media", { p_entity_kind: entityType, p_entity_id: entityId, p_media_id: result.source.id, p_expected_version: expectedVersion });
    if (attachError) {
      const errorCode = attachError.code === "54000" ? "gallery_limit_reached" : attachError.code === "40001" ? "conflict" : "association_failed";
      return NextResponse.json({ status: "stored_for_review", assetId: result.source.id, error: errorCode }, { status: 202, headers: responseHeaders });
    }
    return NextResponse.json({ status: "awaiting_review", assetId: result.source.id, derivativeIds: result.derivatives.map((item) => item.id) }, { status: 201, headers: responseHeaders });
  } catch (error) {
    if (error instanceof MediaValidationError) {
      const unsupported = /unsupported|supported image/i.test(error.message);
      return NextResponse.json({ error: unsupported ? "unsupported_media_format" : "invalid_media_file", message: error.message }, { status: 422, headers: responseHeaders });
    }
    if (error instanceof MediaProcessingError) {
      return NextResponse.json({ error: "media_processing_failed", originalPreserved: error.originalPreserved, assetId: error.assetId, recoveryStatus: error.recoveryStatus, reconciliationRequired: error.reconciliationRequired }, { status: 422, headers: responseHeaders });
    }
    return NextResponse.json({ error: "media_processing_failed" }, { status: 422, headers: responseHeaders });
  }
}
