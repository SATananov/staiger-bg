import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";

import { loadAuthorizedBrandingSource } from "@/services/media/branding-source-access";
import { brandedObjectKey, createBrandingKey, renderBrandedImage, validateBrandingSettings } from "@/services/media/branding";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { readBoundedJson } from "../request";
import { uploadAndVerifyBrandingObject, verifyStoredBrandingObject } from "@/services/media/branding-persistence";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };

export async function POST(request: NextRequest) {
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });

  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ error: "request_denied" }, { status: 403, headers: noStore });
  }
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: "not_found" }, { status: access.status, headers: noStore });
  const parsed = await readBoundedJson(request);
  if (!parsed.ok) return NextResponse.json({ error: "invalid_request" }, { status: parsed.reason === "too_large" ? 413 : 400, headers: noStore });
  const body = parsed.body;
  const machineId = typeof body.machineId === "string" ? body.machineId : "";
  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  const confirmUnclassified = body.confirmUnclassified === true;
  let settings;
  try { settings = validateBrandingSettings(body.settings); }
  catch { return NextResponse.json({ error: "invalid_settings" }, { status: 400, headers: noStore }); }

  const source = await loadAuthorizedBrandingSource({ client: access.context.client, machineId, sourceId, confirmUnclassified });
  if (!source.ok) {
    const status = source.reason === "unavailable" ? 503 : source.reason === "confirmation_required" ? 422 : 404;
    return NextResponse.json({ error: source.reason }, { status, headers: noStore });
  }
  try {
    const output = await renderBrandedImage({ originalBytes: source.originalBytes, logoBytes: source.logoBytes, settings });
    const brandingKey = createBrandingKey({ sourceSha256: source.source.sha256.trim().toLowerCase(), logoBytes: source.logoBytes, settings });
    const objectKey = brandedObjectKey(sourceId, brandingKey);
    const pSettings = {
      logo_width_percent: settings.logoWidthPercent,
      opacity_percent: settings.opacityPercent,
      margin_percent: settings.marginPercent,
    };
    const service = createSupabaseServiceClient();
    const positioned = settings.logoXPercent !== undefined && settings.logoYPercent !== undefined;
    const reserveArgs = {
      p_actor_id: access.context.userId,
      p_actor_aal: access.context.aal,
      p_machine_id: machineId,
      p_source_id: sourceId,
      p_source_sha256: source.source.sha256.trim().toLowerCase(),
      p_branding_key: brandingKey,
      p_settings: pSettings,
      p_output_sha256: output.sha256,
      p_byte_size: output.bytes.length,
      p_width: output.width,
      p_height: output.height,
      p_confirm_unclassified: confirmUnclassified,
    };
    const { data: reservation, error: reserveError } = positioned
      ? await service.rpc("phase124_reserve_positioned_branded_variant", {...reserveArgs,
          p_position: {x: settings.logoXPercent, y: settings.logoYPercent}})
      : await service.rpc("phase121_reserve_branded_variant", reserveArgs);
    if (reserveError || !Array.isArray(reservation) || !reservation[0]) {
      const status = reserveError?.code === "54000" ? 409 : reserveError?.code === "42501" ? 404 : reserveError?.code === "22023" ? 422 : 503;
      const code = reserveError?.code === "54000" ? "variant_limit" : reserveError?.code === "42501" ? "not_found" : reserveError?.code === "22023" ? "source_not_eligible" : "save_unavailable";
      return NextResponse.json({ error: code }, { status, headers: noStore });
    }
    const row = reservation[0] as { asset_id: string; operation_token: string | null; storage_bucket: string; storage_key: string; processing_status: string; sha256: string; was_existing: boolean };
    if (row.storage_bucket !== "machine-images" || row.storage_key !== objectKey || row.sha256.trim().toLowerCase() !== output.sha256) {
      return NextResponse.json({ error: "save_unavailable" }, { status: 503, headers: noStore });
    }

    if (["review", "ready"].includes(row.processing_status)) {
      const verifiedObject = await verifyStoredBrandingObject({
        store: service.storage.from("machine-images"), path: row.storage_key,
        expectedByteSize: output.bytes.length, expectedSha256: output.sha256,
      });
      if (!verifiedObject.ok) {
        return NextResponse.json({ error: "saved_version_unavailable" }, { status: 503, headers: noStore });
      }
    } else {
      if (!row.operation_token) return NextResponse.json({ error: "save_incomplete" }, { status: 503, headers: noStore });
      const verifiedObject = await uploadAndVerifyBrandingObject({
        store: service.storage.from("machine-images"), path: row.storage_key,
        expectedBytes: output.bytes, expectedSha256: output.sha256,
      });
      if (!verifiedObject.ok) {
        return NextResponse.json({ error: "save_incomplete" }, { status: 503, headers: noStore });
      }
      const { error: completeError } = await service.rpc("phase121_complete_branded_variant", {
        p_operation_token: row.operation_token,
        p_asset_id: row.asset_id,
        p_verified_sha256: verifiedObject.sha256,
        p_verified_byte_size: verifiedObject.byteSize,
      });
      if (completeError) return NextResponse.json({ error: "save_incomplete" }, { status: 503, headers: noStore });
    }
    return NextResponse.json({
      derivativeId: row.asset_id,
      previewUrl: `/api/admin/media/${sourceId}/preview?machineId=${encodeURIComponent(machineId)}&variant=branded&derivativeId=${encodeURIComponent(row.asset_id)}`,
      reviewStatus: "draft",
      published: false,
      idempotent: row.was_existing,
    }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "save_unavailable" }, { status: 503, headers: noStore });
  }
}

