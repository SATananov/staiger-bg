import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { requireRequestAccess } from "@/lib/admin/access";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { loadAuthorizedBrandingSource } from "@/services/media/branding-source-access";
import { StudioPreviewCache, type PreviewScope } from "@/services/media/studio-preview-cache";
import { validateStudioRenderSettings } from "@/services/media/studio-preview-settings";
import { composeStudioLocally, segmentStudioLocally, StudioWorkerError } from "@/services/media/studio-preview-engine";
import { isStudioAiMode } from "@/services/media/studio-ai-modes";
import { MAX_EDITOR_JSON_BYTES, MAX_EDITOR_PIXELS, validEditorDimensions } from "@/services/media/studio-mask-edit";
import { normalizeEditedMask } from "@/services/media/studio-mask-png";
import { readBoundedJson } from "../request";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 150;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const cache = new StudioPreviewCache();
let running = false;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });
/** Preview only. Auth and original download use the existing AAL2/association guard; no mutations. */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request) || request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return fail("request_denied", 403);
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return fail("not_found", access.status);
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
  if (!process.env.STAIGER_STUDIO_PYTHON) return fail("studio_unavailable", 503);
  if (running) return fail("studio_busy", 429);
  running = true;
  const started = performance.now();
  try {
    const source = await loadAuthorizedBrandingSource({ client: access.context.client, machineId, sourceId, confirmUnclassified: body.confirmUnclassified === true });
    if (!source.ok) return fail(source.reason, source.reason === "unavailable" ? 503 : source.reason === "confirmation_required" ? 422 : 404);
    if (request.signal.aborted) return fail("studio_cancelled", 499);
    const scope: PreviewScope = { actorId: access.context.userId, machineId, sourceId, sourceSha256: source.source.sha256.trim().toLowerCase(), mode };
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
    if (editorAction === "apply") {
      try { mask = await normalizeEditedMask(body.editedMask, mask); } catch { return fail("studio_editor_invalid", 422); }
    }
    const logoPngBytes = settings.includeLogo ? await sharp(source.logoBytes, { density: 144 }).png().toBuffer() : Buffer.alloc(0);
    const result = await composeStudioLocally({ originalBytes: source.originalBytes, maskBytes: mask, logoPngBytes, settings, mode, signal: request.signal });
    if (request.signal.aborted) return fail("studio_cancelled", 499);
    return new Response(new Uint8Array(result.bytes), { headers: { ...noStore, "Content-Type": "image/webp", "X-Studio-Mask-Token": maskToken, "X-Studio-Mask-Reused": String(Boolean(token)), "X-Studio-Preview": "temporary", "X-Studio-Manual-Mask": String(editorAction === "apply"), "X-Studio-AI-Mode": mode, "X-Studio-Elapsed-Ms": String(Math.max(0, Math.round(performance.now() - started))), "X-Image-Width": String(result.width), "X-Image-Height": String(result.height) } });
  } catch (error) {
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
