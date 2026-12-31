import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";

import { loadAuthorizedBrandingSource } from "@/services/media/branding-source-access";
import { renderBrandedImage, validateBrandingSettings } from "@/services/media/branding";
import { readBoundedJson } from "../request";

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
    return new Response(new Uint8Array(output.bytes), { status: 200, headers: {
      ...noStore,
      "Content-Type": "image/webp",
      "Content-Length": String(output.bytes.length),
      "X-Image-Width": String(output.width),
      "X-Image-Height": String(output.height),
      "X-Branding-Preview": "temporary",
    } });
  } catch {
    return NextResponse.json({ error: "preview_failed" }, { status: 422, headers: noStore });
  }
}
