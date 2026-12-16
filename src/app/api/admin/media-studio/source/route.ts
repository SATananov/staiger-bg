import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { loadAuthorizedBrandingSource } from "@/services/media/branding-source-access";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };

export async function GET(request: NextRequest) {
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: "not_found" }, { status: access.status, headers: noStore });
  const machineId = request.nextUrl.searchParams.get("machineId") ?? "";
  const sourceId = request.nextUrl.searchParams.get("sourceId") ?? "";
  const source = await loadAuthorizedBrandingSource({ client: access.context.client, machineId, sourceId, confirmUnclassified: true });
  if (!source.ok) return NextResponse.json({ error: "not_found" }, { status: source.reason === "unavailable" ? 503 : 404, headers: noStore });
  return new Response(new Uint8Array(source.originalBytes), { status: 200, headers: {
    ...noStore,
    "Content-Type": source.source.mime_type,
    "Content-Length": String(source.originalBytes.length),
    "Content-Disposition": "inline",
  } });
}
