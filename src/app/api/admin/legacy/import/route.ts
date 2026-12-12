import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { diagnoseM09PilotPdfs, importM09Pilot, previewM09Pilot, recoverM09MissingMediaAndPreserveSpecs, retryM09PilotDocuments } from "@/services/legacy-import/import.ts";
import { M09_ARCHIVE_SHA256 } from "@/services/legacy-import/m09-pilot.ts";
import { assertM09LocalRuntime } from "@/services/legacy-import/m09-pilot.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const localProject = "staiger-bg-phase08-local";

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : "import_failed";
  if (message === "local_import_environment_mismatch") return { status: 503, body: { error: "local_import_environment_mismatch", expectedApi: "http://127.0.0.1:56321", expectedProject: localProject } };
  return { status: 422, body: { error: "legacy_import_failed", detail: message.slice(0, 400) } };
}

export async function GET() {
  try { assertM09LocalRuntime(); }
  catch (error) { const result = safeError(error); return NextResponse.json(result.body, { status: result.status, headers }); }
  const access = await requireRequestAccess("admin:read");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers });
  if (!access.context.roles.includes("owner")) return NextResponse.json({ error: "owner_required" }, { status: 403, headers });
  try { return NextResponse.json(await previewM09Pilot(access.context.client, true), { headers }); }
  catch (error) { const result = safeError(error); return NextResponse.json(result.body, { status: result.status, headers }); }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
  try { assertM09LocalRuntime(); }
  catch (error) { const result = safeError(error); return NextResponse.json(result.body, { status: result.status, headers }); }
  const access = await requireRequestAccess("content:draft");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers });
  if (!access.context.roles.includes("owner")) return NextResponse.json({ error: "owner_required" }, { status: 403, headers });
  try {
    const body = await request.json() as { mode?: string; confirmArchiveSha256?: string; offset?: number; limit?: number; full?: boolean };
    if (body.mode === "preview") return NextResponse.json(await previewM09Pilot(access.context.client, true), { headers });
    if (body.mode === "diagnose_pdfs") return NextResponse.json(await diagnoseM09PilotPdfs(), { headers });
    if (body.mode === "retry_missing_pdfs") {
      if (body.confirmArchiveSha256 !== M09_ARCHIVE_SHA256) return NextResponse.json({ error: "explicit_archive_confirmation_required" }, { status: 400, headers });
      const result = await retryM09PilotDocuments(access.context.client);
      return NextResponse.json(result, { status: result.outcomes.some((item) => item.result === "failed") ? 207 : 200, headers });
    }
    if (body.mode === "recover_missing_media_and_preserve_specs") {
      if (body.confirmArchiveSha256 !== M09_ARCHIVE_SHA256) return NextResponse.json({ error: "explicit_archive_confirmation_required" }, { status: 400, headers });
      const result = await recoverM09MissingMediaAndPreserveSpecs(access.context.client, access.context.userId);
      return NextResponse.json(result, { status: result.recovery.failed || result.recovery.orderFailures.length ? 207 : 200, headers });
    }
    if (body.mode !== "import" || body.confirmArchiveSha256 !== M09_ARCHIVE_SHA256) {
      return NextResponse.json({ error: "explicit_archive_confirmation_required", archive_sha256: M09_ARCHIVE_SHA256 }, { status: 400, headers });
    }
    const offset = Number.isSafeInteger(body.offset) && Number(body.offset) >= 0 ? Number(body.offset) : 0;
    const limit = Number.isSafeInteger(body.limit) && Number(body.limit) > 0 && Number(body.limit) <= 4 ? Number(body.limit) : 4;
    const result = await importM09Pilot(access.context.client, access.context.userId, { full: body.full === true, offset, limit });
    return NextResponse.json(result, { status: result.failed.length ? 207 : 200, headers });
  } catch (error) {
    const result = safeError(error);
    return NextResponse.json(result.body, { status: result.status, headers });
  }
}
