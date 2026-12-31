import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {documentAllowed} from "@/app/admin/staff/document-access-check";
import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(_request: NextRequest, { params }: { params: Promise<{ versionId: string }> }) {
  if (!isAllowedAdminMutationOrigin(_request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });

  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers });
  if(!await documentAllowed(access.context,"read") || !await documentAllowed(access.context,"extract")) return NextResponse.json({error:"forbidden"},{status:403});
  const { versionId } = await params;
  if (!uuid.test(versionId)) return NextResponse.json({ error: "not_found" }, { status: 404, headers });
  const { data: runId, error } = await access.context.client.rpc("phase086_start_extraction", { p_version: versionId, p_engine: "pdfjs-native", p_engine_version: "6.5.438", p_config: { page_limit: 200, total_text_limit: 2_000_000, native_text_only: true, coordinate_lines: true } });
  if (error || typeof runId !== "string") return NextResponse.json({ error: "extraction_unavailable" }, { status: 409, headers });
  return NextResponse.json({ runId, status: "queued" }, { status: 202, headers });
}
