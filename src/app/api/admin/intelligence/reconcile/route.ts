import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { NextResponse } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
export async function POST(request: Request){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
const access=await requireRequestAccess("content:draft");if(!access.ok)return NextResponse.json({error:access.reason},{status:access.status,headers});const {data,error}=await access.context.client.rpc("phase086_reconcile_stale_extractions",{p_older_than:"20 minutes"});if(error)return NextResponse.json({error:"reconciliation_unavailable"},{status:409,headers});return NextResponse.json({reconciled:Number(data)},{headers});}
