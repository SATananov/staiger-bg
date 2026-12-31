import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { NextResponse } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:Request,{params}:{params:Promise<{candidateId:string}>}){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
const access=await requireRequestAccess("content:draft");if(!access.ok)return NextResponse.json({error:access.reason},{status:access.status,headers});const {candidateId}=await params;if(!uuid.test(candidateId)||Number(request.headers.get("content-length")??0)>16000)return NextResponse.json({error:"invalid_request"},{status:400,headers});let b:Record<string,unknown>;try{b=await request.json();}catch{return NextResponse.json({error:"invalid_request"},{status:400,headers});}if(!Number.isInteger(b.expectedVersion)||!(["confirm","correct","reject"].includes(String(b.decision))))return NextResponse.json({error:"invalid_request"},{status:400,headers});const {data,error}=await access.context.client.rpc("phase086_review_specification_candidate",{p_candidate:candidateId,p_expected_version:b.expectedVersion,p_decision:b.decision,p_corrected:b.corrected??null,p_reason:typeof b.reason==="string"?b.reason:null,p_conflict_reviewed:b.conflictReviewed===true});if(error)return NextResponse.json({error:"review_unavailable"},{status:409,headers});return NextResponse.json({rowVersion:data},{headers});}
