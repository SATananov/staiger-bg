import {settingsAllowed} from "@/app/admin/staff/settings-access-check";
import { NextResponse } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { parseActivitySummary } from "@/lib/admin/activity-model";

export async function GET() {
  const headers = {"Cache-Control":"private, no-store"};
  const access = await requireRequestAccess("staff:manage");
  if (!access.ok) return NextResponse.json({available:false},{status:access.status,headers});
  if (!await settingsAllowed(access.context,"activity")) return NextResponse.json({available:false},{status:403,headers});
  const {data,error} = await access.context.client.rpc("admin_v3_activity_summary");
  const summary = !error && parseActivitySummary(data,process.env.STAIGER_VISITOR_ACTIVITY === "1");
  if (!summary) return NextResponse.json({available:false},{status:503,headers});
  return NextResponse.json(summary,{headers});
}
