import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getControlledMediaUrl } from "@/services/media/service.ts";
import { createSupabaseMediaServices } from "@/services/media/supabase-adapter.ts";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function GET(request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (!UUID.test(assetId)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  const variant = request.nextUrl.searchParams.get("variant") ?? "main";
  if (variant !== "main" && variant !== "thumbnail") return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  try {
    const { url, key } = getSupabasePublicConfig();
    const lookupClient = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const services = createSupabaseMediaServices({ requestClient: lookupClient, serviceClient: createSupabaseServiceClient() });
    const signedUrl = await getControlledMediaUrl({ services, assetId, variant });
    return NextResponse.json({ url: signedUrl, expiresInSeconds: 180 }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }
}
