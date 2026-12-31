import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { requireRequestAccess } from "@/lib/admin/access";

import { loadAuthorizedBrandingSource } from "@/services/media/branding-source-access";
import { StudioPreviewCache, type PreviewScope } from "@/services/media/studio-preview-cache";
import { validateStudioRenderSettings } from "@/services/media/studio-preview-settings";
import { composeStudioLocally, segmentStudioLocally, StudioWorkerError } from "@/services/media/studio-preview-engine";
import { isStudioAiMode } from "@/services/media/studio-ai-modes";
import { MAX_EDITOR_JSON_BYTES, MAX_EDITOR_PIXELS, validEditorDimensions } from "@/services/media/studio-mask-edit";
import { normalizeEditedMask } from "@/services/media/studio-mask-png";
import { persistStudioVersion, reopenStudioVersion, studioPersistenceEnabled, StudioPersistenceError } from "@/services/media/studio-version-persistence";
import { readBoundedJson } from "../request";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 150;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const cache = new StudioPreviewCache();
let running = false;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });
/** Preview, or explicitly enabled private persistence after AAL2/association guard. */
export async function POST(request: NextRequest) {
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });

  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return fail("request_denied", 403);
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return fail("not_found", access.status);
  const persistence = request.headers.get("X-Studio-Persistence");
  if (persistence !== null && persistence !== "save" && persistence !== "open") return fail("invalid_request", 400);
  if (persistence && !studioPersistenceEnabled()) return fail("studio_persistence_disabled", 503);
  const editorAction = request.headers.get("X-Studio-Editor");
  if (editorAction !== null && editorAction !== "read" && editorAction !== "apply") return fail("invalid_request", 400);
  const parsed = await readBoundedJson(request, editorAction === "apply" ? MAX_EDITOR_JSON_BYTES : 4096);
  if (!parsed.ok) return fail("invalid_request", parsed.reason === "too_large" ? 413 : 400);
  const body = parsed.body;
  const mode = body.aiMode;
  if (!isStudioAiMode(mode)) return fail("invalid_request", 400);
  let settings;
  try { settings = validateStudioRenderSettings(body.settings); } catch { return fail("invalid_settings", 400); }
  const machineId = typeof body.machineId === "string" ? body.machineId : "";
  const sourceId = typeof body.sourceId === "string" ? body.sourceId : "";
  const token = typeof body.maskToken === "string" ? body.maskToken : "";
  if (token && !/^[0-9a-f]{64}$/.test(token)) return fail("invalid_request", 400);
  if (editorAction && !token) return fail("invalid_request", 400);
  if ((editorAction === "apply") !== (typeof body.editedMask === "string")) return fail("invalid_request", 400);
  if (persistence === "save" && (!token || body.confirmReview !== true || editorAction === "read")) return fail("invalid_request", 400);
  if (persistence === "open" && (editorAction || token || typeof body.derivativeId !== "string")) return fail("invalid_request", 400);
  if (persistence !== "open" && !process.env.STAIGER_STUDIO_PYTHON) return fail("studio_unavailable", 503);
  if (running) return fail("studio_busy", 429);
  running = true;
  const started = performance.now();
  try {
    const source = await loadAuthorizedBrandingSource({ client: access.context.client, machineId, sourceId, confirmUnclassified: body.confirmUnclassified === true });
    if (!source.ok) return fail(source.reason, source.reason === "unavailable" ? 503 : source.reason === "confirmation_required" ? 422 : 404);
    if (request.signal.aborted) return fail("studio_cancelled", 499);
    const scope: PreviewScope = { actorId: access.context.userId, machineId, sourceId, sourceSha256: source.source.sha256.trim().toLowerCase(), mode };
    if (persistence === "open") {
      const restored = await reopenStudioVersion({access:access.context,machineId,sourceId,derivativeId:body.derivativeId as string,source});
      if(request.signal.aborted) return fail("studio_cancelled",499);
      const restoredToken = cache.put({...scope,mode:restored.aiMode},restored.baseMask);
      return NextResponse.json({maskToken:restoredToken,aiMode:restored.aiMode,settings:restored.settings,editedMask:restored.editedMask?.toString("base64")??null,outputSha256:restored.outputSha256,previewUrl:restored.previewUrl,derivativeId:restored.derivativeId,published:false},{headers:noStore});
    }
    let mask: Buffer;
    let maskToken = token;
    if (token) {
      const cached = cache.get(token, scope);
      if (!cached) return fail("studio_mask_expired", 409);
      mask = cached;
    } else {
      const segmented = await segmentStudioLocally({ originalBytes: source.originalBytes, mode, signal: request.signal });
      if (request.signal.aborted) return fail("studio_cancelled", 499);
      mask = segmented.maskBytes;
      maskToken = cache.put(scope, mask);
    }
    if (editorAction === "read") {
      const meta = await sharp(mask, {limitInputPixels:MAX_EDITOR_PIXELS}).metadata().catch(() => null);
      if (!meta || !validEditorDimensions(meta.width ?? 0,meta.height ?? 0)) return fail("studio_editor_size", 422);
      return new Response(new Uint8Array(mask), {headers:{...noStore,"Content-Type":"image/png","X-Studio-Mask-Token":maskToken,"X-Studio-AI-Mode":mode}});
    }
    const baseMask = mask;
    if (editorAction === "apply") {
      try { mask = await normalizeEditedMask(body.editedMask, mask); } catch { return fail("studio_editor_invalid", 422); }
    }
    const logoPngBytes = settings.includeLogo ? await sharp(source.logoBytes, { density: 144 }).png().toBuffer() : Buffer.alloc(0);
    const result = await composeStudioLocally({ originalBytes: source.originalBytes, maskBytes: mask, logoPngBytes, settings, mode, signal: request.signal });
    if (request.signal.aborted) return fail("studio_cancelled", 499);
    if(persistence === "save") {
      const saved = await persistStudioVersion({access:access.context,scope:{...scope,mode},source,settings,baseMask,editedMask:editorAction === "apply" ? mask : null,output:result,previewSha:body.previewSha256,confirmReview:body.confirmReview===true,confirmUnclassified:body.confirmUnclassified===true});
      return NextResponse.json(saved,{headers:noStore});
    }
    return new Response(new Uint8Array(result.bytes), { headers: { ...noStore, "Content-Type": "image/webp", "X-Studio-Mask-Token": maskToken, "X-Studio-Mask-Reused": String(Boolean(token)), "X-Studio-Preview": "temporary", "X-Studio-Manual-Mask": String(editorAction === "apply"), "X-Studio-AI-Mode": mode, "X-Studio-Output-Sha256": result.sha256, "X-Studio-Elapsed-Ms": String(Math.max(0, Math.round(performance.now() - started))), "X-Image-Width": String(result.width), "X-Image-Height": String(result.height) } });
  } catch (error) {
    if (error instanceof StudioPersistenceError) return fail(error.code,error.status);
    if (!(error instanceof StudioWorkerError)) return fail("studio_failed", 503);
    switch (error.code) {
      case "busy": return fail("studio_busy", 429);
      case "timeout": return fail("studio_timeout", 504);
      case "cancelled": return fail("studio_cancelled", 499);
      case "configuration": case "model_unavailable": case "dependency_missing": return fail("studio_unavailable", 503);
      case "memory_pressure": return fail("studio_memory_pressure", 503);
      case "image_decode": return fail("image_unsupported", 422);
      default: return fail("studio_failed", 503);
    }
  } finally { running = false; }
}
