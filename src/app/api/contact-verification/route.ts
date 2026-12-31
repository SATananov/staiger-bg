import { NextResponse, type NextRequest } from "next/server";
import { getSiteOrigin } from "@/lib/supabase/config";
import { verifyPublicSubmission, turnstileFailure } from "@/lib/turnstile/server";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const reply = (status: number, error?: string) => NextResponse.json(error ? { error } : { verified: true }, {
    status, headers: { "Cache-Control": "no-store" },
  });
  try {
    if (request.headers.get("origin") !== getSiteOrigin()) return reply(403, "origin");
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || !request.body) return reply(400, "invalid");
    const reader = request.body.getReader();
    let size = 0;
    const chunks: Uint8Array[] = [];
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) { await reader.cancel(); return reply(413, "invalid"); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    let body: { token?: unknown };
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(400, "invalid"); }
    const result = await verifyPublicSubmission(request, body?.token, "contact");
    if (result !== "valid") { const failure = turnstileFailure(result); return reply(failure.status, failure.error); }
    return reply(200);
  } catch { return reply(503, "unavailable"); }
}
