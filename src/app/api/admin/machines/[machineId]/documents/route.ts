import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {documentAllowed} from "@/app/admin/staff/document-access-check";
import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { validateMediaFile, MediaValidationError } from "@/services/media/validation.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function POST(request: NextRequest, { params }: { params: Promise<{ machineId: string }> }) {
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers: noStore });
  if(!await documentAllowed(access.context,"read") || !await documentAllowed(access.context,"upload")) return NextResponse.json({error:"forbidden"},{status:403});
  const { machineId } = await params;
  if (!UUID.test(machineId)) return NextResponse.json({ error: "invalid_machine" }, { status: 400, headers: noStore });
  if (Number(request.headers.get("content-length") ?? 0) > 26 * 1024 * 1024) return NextResponse.json({ error: "file_too_large" }, { status: 413, headers: noStore });
  const { data: machine, error: machineError } = await access.context.client.from("machines").select("id,row_version,publication_status,deleted_at").eq("id", machineId).maybeSingle();
  if (machineError) return NextResponse.json({ error: "authorization_unavailable" }, { status: 503, headers: noStore });
  if (!machine || machine.deleted_at) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  if (machine.publication_status !== "draft") return NextResponse.json({ error: "revision_required" }, { status: 409, headers: noStore });
  try {
    const form = await request.formData();
    const file = form.get("file"); const expectedVersion = Number(form.get("rowVersion"));
    const familyId = String(form.get("familyId") ?? "");
    let accessClass = String(form.get("accessClassification") ?? "internal");
    if (!(file instanceof File) || !file.size || file.size > 25 * 1024 * 1024 || !Number.isSafeInteger(expectedVersion)) return NextResponse.json({ error: "invalid_request" }, { status: 400, headers: noStore });
    if (expectedVersion !== machine.row_version) return NextResponse.json({ error: "conflict" }, { status: 409, headers: noStore });
    if (familyId) {
      if (!UUID.test(familyId)) return NextResponse.json({ error: "invalid_family" }, { status: 400, headers: noStore });
      const { data: family, error } = await access.context.client.from("technical_document_families").select("access_classification").eq("id", familyId).maybeSingle();
      if (error || !family) return NextResponse.json({ error: "document_not_found" }, { status: 404, headers: noStore });
      accessClass = family.access_classification;
    }
    if (!["internal", "owner_only", "public_intended"].includes(accessClass) || ((accessClass === "owner_only" || accessClass === "public_intended") && !access.context.roles.includes("owner"))) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
    const bytes = Buffer.from(await file.arrayBuffer());
    const validated = await validateMediaFile({ bytes, originalFilename: file.name, declaredMimeType: file.type, mediaKind: accessClass === "owner_only" ? "private_document" : "document", signal: request.signal });
    const assetId = randomUUID(); const bucket = accessClass === "owner_only" ? "private-documents" : "machine-documents";
    const mediaKind = accessClass === "owner_only" ? "private_document" : "document";
    const storageKey = `${machineId}/${assetId}/${validated.sha256}.pdf`;
    const locales=["bg-BG","en-GB","el-GR","sr-Latn-RS"] as const;
    const titleByLocale=Object.fromEntries(locales.map(locale=>[locale,String(form.get(`title_${locale}`)??"").slice(0,200)]));
    const descriptionByLocale=Object.fromEntries(locales.map(locale=>[locale,String(form.get(`description_${locale}`)??"").slice(0,3000)]));
    const metadata = { classification: String(form.get("classification") ?? "other_technical_documentation"),
      document_language: String(form.get("documentLanguage") ?? "bg-BG"),
      title_by_locale: titleByLocale,
      description_by_locale: descriptionByLocale,
      access_classification: accessClass, version_label: String(form.get("versionLabel") ?? "").slice(0, 80) };
    const { data: registered, error: registerError } = await access.context.client.rpc("phase084_register_document_asset", {
      p_machine_id: machineId,
      p_asset: { id: assetId, sha256: validated.sha256, storage_key: storageKey, mime_type: validated.mimeType, byte_size: validated.byteSize,
        variant_name: "original", original_filename: validated.originalFilename, storage_bucket: bucket, media_kind: mediaKind },
      p_metadata: metadata, p_family_id: familyId || null,
    });
    if (registerError || !registered?.[0]) return NextResponse.json({ error: registerError?.code === "40001" ? "conflict" : "reservation_failed" }, { status: 422, headers: noStore });
    let uploadFailed = false;
    try {
      const uploaded = await createSupabaseServiceClient().storage.from(bucket).upload(storageKey, validated.bytes,
        { contentType: "application/pdf", cacheControl: "0", upsert: false });
      uploadFailed = Boolean(uploaded.error);
    } catch { uploadFailed = true; }
    if (uploadFailed) {
      await access.context.client.rpc("phase084_set_document_ingest_status", { p_asset_id: assetId, p_processing: "failed", p_recovery: "source_outcome_unknown" });
      return NextResponse.json({ error: "upload_outcome_unknown", assetId, recoveryStatus: "source_outcome_unknown" }, { status: 202, headers: noStore });
    }
    const preserved = await access.context.client.rpc("phase084_set_document_ingest_status", { p_asset_id: assetId, p_processing: "processing", p_recovery: "source_preserved" });
    if (preserved.error) return NextResponse.json({ error: "stored_reconciliation_required", assetId }, { status: 202, headers: noStore });
    const ready = await access.context.client.rpc("phase084_set_document_ingest_status", { p_asset_id: assetId, p_processing: "review", p_recovery: "ready" });
    if (ready.error) return NextResponse.json({ error: "stored_reconciliation_required", assetId }, { status: 202, headers: noStore });
    const attached = await access.context.client.rpc("phase084_attach_machine_document", {
      p_machine_id: machineId, p_version_id: registered[0].version_id, p_expected_version: expectedVersion, p_editor_manageable: false,
    });
    if (attached.error) return NextResponse.json({ status: "stored_for_review", assetId, versionId: registered[0].version_id,
      error: attached.error.code === "40001" ? "conflict" : "association_failed" }, { status: 202, headers: noStore });
    return NextResponse.json({ status: "uploaded_and_attached", assetId, familyId: registered[0].family_id, versionId: registered[0].version_id }, { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof MediaValidationError) return NextResponse.json({ error: "invalid_pdf", message: error.message }, { status: 422, headers: noStore });
    return NextResponse.json({ error: "document_upload_failed" }, { status: 422, headers: noStore });
  }
}
