import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireRequestAccess } from "@/lib/admin/access";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { validatePdfStructure } from "@/services/media/pdf-validation";
import { extractPdfNativeText, PdfExtractionError } from "@/services/technical-intelligence/pdf-native-extraction";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function codeOf(error:unknown):string { if(error instanceof PdfExtractionError)return error.code; if(error&&typeof error==="object"&&"name" in error&&String(error.name)==="PdfStructureError") return "unsupported_pdf"; return "processing_failed"; }
export async function POST(request:NextRequest,{params}:{params:Promise<{runId:string}>}){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });

 const access=await requireRequestAccess("content:draft");if(!access.ok)return NextResponse.json({error:access.reason},{status:access.status,headers});
 const {runId}=await params;if(!uuid.test(runId))return NextResponse.json({error:"not_found"},{status:404,headers});
 const {data:run,error:runError}=await access.context.client.from("document_extraction_runs").select("document_version_id").eq("id",runId).maybeSingle();
 if(runError||!run)return NextResponse.json({error:"operation_unavailable"},{status:404,headers});
 const {data:claimed,error:claimError}=await access.context.client.rpc("phase086_claim_extraction",{p_run:runId});if(claimError||claimed!==true)return NextResponse.json({error:"operation_not_claimed"},{status:409,headers});
 const service=createSupabaseServiceClient();
 try{
  const {data:source,error:sourceError}=await access.context.client.rpc("phase085_library_document_object",{p_version_id:run.document_version_id});const row=Array.isArray(source)?source[0]:source;
  if(sourceError||!row)throw new PdfExtractionError("unsupported_pdf","Authorized immutable source is unavailable.");
  if(row.mime_type!=="application/pdf"||Number(row.byte_size)>25*1024*1024)throw new PdfExtractionError("unsupported_pdf","Only bounded PDF source versions are supported.");
  const {data:blob,error:downloadError}=await service.storage.from(row.storage_bucket).download(row.storage_key);if(downloadError||!blob)throw new PdfExtractionError("processing_failed","Original private document is unavailable.");
  const bytes=new Uint8Array(await blob.arrayBuffer());if(bytes.byteLength!==Number(row.byte_size))throw new PdfExtractionError("source_changed","Original document size changed.");
  const digest=createHash("sha256").update(bytes).digest("hex"),storedHash=String(row.sha256).replace(/^\\x/i,"").toLowerCase();if(digest!==storedHash)throw new PdfExtractionError("source_changed","Original document digest changed.");
  await validatePdfStructure(Buffer.from(bytes),request.signal);
  const result=await extractPdfNativeText(bytes,request.signal,async()=>{const {data,error}=await access.context.client.rpc("phase086_extraction_cancel_requested",{p_run:runId});if(error)throw new Error("cancellation_check_failed");return data===true;});
  const {data:completed,error:completeError}=await service.rpc("phase086_complete_extraction",{p_run:runId,p_pages:result.pages});
  if(completeError||!completed)throw new Error("completion_persistence_failed");
  return NextResponse.json({runId,...completed},{status:200,headers});
 }catch(error){
  const code=codeOf(error);const {data:failed,error:failureError}=await service.rpc("phase086_fail_extraction",{p_run:runId,p_error:code});
  if(failureError||!failed)return NextResponse.json({runId,status:"status_unknown",error:"persistence_unavailable",reconciliationRequired:true},{status:503,headers});
  return NextResponse.json({runId,status:failed,error:code},{status:code==="cancelled"?200:422,headers});
 }
}
