import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, {status:403});
  const access = await requireRequestAccess("presence:touch");
  if (!access.ok) return new NextResponse(null,{status:access.status});
  const { error } = await access.context.client.rpc("admin_v3_staff_heartbeat");
  return new NextResponse(null,{status:error ? 503 : 204,headers:{"Cache-Control":"no-store"}});
}
