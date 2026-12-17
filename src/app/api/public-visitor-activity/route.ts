import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSiteOrigin } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request: NextRequest) {
  const reply = (status: number) => new NextResponse(null,{status,headers:{"Cache-Control":"no-store"}});
  if (process.env.STAIGER_VISITOR_ACTIVITY !== "1") return reply(404);
  try {
    if (request.headers.get("origin") !== getSiteOrigin()) return reply(403);
    if (request.headers.get("content-type")?.split(";")[0] !== "text/plain") return reply(415);
    if (!request.body) return reply(400);
    const reader = request.body.getReader();
    let size = 0;
    const decoder = new TextDecoder();
    let token = "";
    try {
      for (;;) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size>36) {await reader.cancel();return reply(400);}
        token += decoder.decode(value,{stream:true});
      }
      token += decoder.decode();
    } finally {reader.releaseLock();}
    if (size!==36 || !uuid.test(token)) return reply(400);
    // Persist only a bounded anonymous bucket, never the supplied identifier.
    const bucket = createHash("sha256").update(token.toLowerCase()).digest().readUInt16BE(0) % 16384;
    const { error } = await createSupabaseServiceClient().rpc("admin_v3_visitor_heartbeat",{p_bucket:bucket});
    return reply(error ? 503 : 204);
  } catch { return reply(503); }
}
