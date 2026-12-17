import { NextResponse } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { parseWorkSummary } from "@/lib/admin/work-summary";
export async function GET() {
  const headers={"Cache-Control":"private, no-store"};
  const staff=await requireRequestAccess("presence:touch");
  if(!staff.ok)return NextResponse.json({available:false},{status:staff.status,headers});
  const {data,error}=await staff.context.client.rpc("admin_v31_work_summary");
  const parsed=!error&&parseWorkSummary(data);
  if(!parsed)return NextResponse.json({available:false},{status:503,headers});
  return NextResponse.json(parsed,{headers});
}
