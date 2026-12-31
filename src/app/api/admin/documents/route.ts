import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {documentAllowed} from "@/app/admin/staff/document-access-check";
import {randomUUID} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {requireRequestAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {validateMediaFile,MediaValidationError} from "@/services/media/validation.ts";
export const runtime="nodejs";export const dynamic="force-dynamic";
const noStore={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie"};const locales=["bg-BG","en-GB","el-GR","sr-Latn-RS"] as const;const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:NextRequest){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const access=await requireRequestAccess("content:draft");if(!access.ok)return NextResponse.json({error:access.reason},{status:access.status,headers:noStore});
  if(!await documentAllowed(access.context,"read") || !await documentAllowed(access.context,"upload")) return NextResponse.json({error:"forbidden"},{status:403});
 if(Number(request.headers.get("content-length")??0)>26*1024*1024)return NextResponse.json({error:"file_too_large"},{status:413,headers:noStore});
 try{const form=await request.formData();const file=form.get("file");if(!(file instanceof File)||!file.size||file.size>25*1024*1024)return NextResponse.json({error:"invalid_request"},{status:400,headers:noStore});
  let accessClass=String(form.get("accessClassification")??"internal");const familyId=String(form.get("familyId")??"");if(familyId&&!uuid.test(familyId))return NextResponse.json({error:"invalid_family"},{status:400,headers:noStore});if(familyId){const {data:family,error}=await access.context.client.from("technical_document_families").select("access_classification").eq("id",familyId).maybeSingle();if(error||!family)return NextResponse.json({error:"document_not_found"},{status:404,headers:noStore});accessClass=family.access_classification;}const isOwner=access.context.roles.includes("owner");if(!["internal","owner_only","public_intended"].includes(accessClass)||(accessClass==="owner_only"&&!isOwner)||(!familyId&&accessClass==="public_intended"&&!isOwner))return NextResponse.json({error:"forbidden"},{status:403,headers:noStore});
  const bytes=Buffer.from(await file.arrayBuffer());const kind=accessClass==="owner_only"?"private_document":"document";const validated=await validateMediaFile({bytes,originalFilename:file.name,declaredMimeType:file.type,mediaKind:kind,signal:request.signal});
  const assetId=randomUUID();const bucket=accessClass==="owner_only"?"private-documents":"machine-documents";const key=`document-library/${assetId}/${validated.sha256}.pdf`;
  const metadata={classification:String(form.get("classification")??"other_technical_documentation"),document_language:String(form.get("documentLanguage")??"bg-BG").slice(0,35),title_by_locale:Object.fromEntries(locales.map(l=>[l,String(form.get(`title_${l}`)??"").slice(0,200)])),description_by_locale:Object.fromEntries(locales.map(l=>[l,String(form.get(`description_${l}`)??"").slice(0,3000)])),access_classification:accessClass,version_label:String(form.get("versionLabel")??"").slice(0,80)};
  const {data:registered,error:reservationError}=await access.context.client.rpc("phase085_register_library_document",{p_asset:{id:assetId,sha256:validated.sha256,storage_key:key,mime_type:validated.mimeType,byte_size:validated.byteSize,variant_name:"original",original_filename:validated.originalFilename,storage_bucket:bucket,media_kind:kind},p_metadata:metadata,p_family_id:familyId||null});
  if(reservationError||!registered?.[0])return NextResponse.json({error:reservationError?.code==="40001"?"conflict":"reservation_failed"},{status:422,headers:noStore});
  const {error:uploadError}=await createSupabaseServiceClient().storage.from(bucket).upload(key,validated.bytes,{contentType:"application/pdf",cacheControl:"0",upsert:false});
  if(uploadError){await access.context.client.rpc("phase085_set_library_ingest_status",{p_asset_id:assetId,p_processing:"failed",p_recovery:"source_outcome_unknown"});return NextResponse.json({error:"upload_outcome_unknown",assetId,recoveryStatus:"source_outcome_unknown"},{status:202,headers:noStore});}
  const preserved=await access.context.client.rpc("phase085_set_library_ingest_status",{p_asset_id:assetId,p_processing:"processing",p_recovery:"source_preserved"});if(preserved.error)return NextResponse.json({error:"stored_reconciliation_required",assetId,recoveryStatus:"source_preserved"},{status:202,headers:noStore});
  const ready=await access.context.client.rpc("phase085_set_library_ingest_status",{p_asset_id:assetId,p_processing:"review",p_recovery:"ready"});if(ready.error)return NextResponse.json({error:"stored_reconciliation_required",assetId,recoveryStatus:"source_preserved"},{status:202,headers:noStore});
  return NextResponse.json({status:"uploaded_unpublished",assetId,familyId:registered[0].family_id,versionId:registered[0].version_id},{status:201,headers:noStore});
 }catch(error){if(error instanceof MediaValidationError)return NextResponse.json({error:"invalid_pdf",message:error.message},{status:422,headers:noStore});return NextResponse.json({error:"document_upload_failed"},{status:422,headers:noStore});}
}


