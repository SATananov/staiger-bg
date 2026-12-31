import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { NextResponse } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(_request:Request,{params}:{params:Promise<{runId:string}>}){
  if (!isAllowedAdminMutationOrigin(_request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
const access=await requireRequestAccess("content:draft");if(!access.ok)return NextResponse.json({error:access.reason},{status:access.status,headers});const {runId}=await params;if(!uuid.test(runId))return NextResponse.json({error:"not_found"},{status:404,headers});const {data,error}=await access.context.client.rpc("phase086_cancel_extraction",{p_run:runId});if(error)return NextResponse.json({error:"operation_unavailable"},{status:409,headers});return NextResponse.json({status:data},{headers});}
