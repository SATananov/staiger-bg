import { NextResponse } from "next/server";
import { getStaffAccess } from "@/lib/admin/access";

export const dynamic = "force-dynamic";

export async function GET() {
  let active = false;
  try {
    const access = await getStaffAccess();
    active = access.ok && access.context.aal === "aal2";
  } catch {
    // A public page must remain usable when staff authentication is unavailable.
  }
  return NextResponse.json({ active }, { headers: { "Cache-Control": "private, no-store" } });
}
