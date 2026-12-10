import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { createSupabaseMediaServices } from "@/services/media/supabase-adapter.ts";
import { getAuthorizedDocumentUrl } from "@/services/media/service.ts";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function GET(_request: NextRequest, { params }: { params: Promise<{ assetId: string }> }) {
  const access = await requireRequestAccess("media:manage");
  if (!access.ok) return NextResponse.json({ error: access.reason }, { status: access.status, headers: noStore });
  const { assetId } = await params;
  if (!UUID.test(assetId)) return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  try {
    const services = createSupabaseMediaServices({ requestClient: access.context.client, serviceClient: createSupabaseServiceClient() });
    const url = await getAuthorizedDocumentUrl({ services, assetId, verifiedActorId: access.context.userId });
    return NextResponse.json({ url, expiresInSeconds: 180 }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: noStore });
  }
}
