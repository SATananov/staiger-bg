import "server-only";
import sharp from "sharp";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { type StaffContext } from "@/lib/admin/access";
import { STUDIO_AI_IDENTITIES, isStudioAiMode, type StudioAiMode } from "./studio-ai-modes.ts";
import { validateStudioRenderSettings, type StudioRenderSettings } from "./studio-preview-settings.ts";
import { sha256 } from "./object-path.ts";
import { MAX_EDITOR_PIXELS, validEditorDimensions } from "./studio-mask-edit.ts";
import { decodeStoredMask, isDigest, studioVersionKey, studioVersionObjectKey, canSaveStudioOutput } from "./studio-version-identity.ts";
import { uploadAndVerifyBrandingObject, verifyStoredBrandingObject } from "./branding-persistence.ts";
import { type PreviewScope } from "./studio-preview-cache.ts";
import { type BrandingSourceAccess } from "./branding-source-access.ts";
import { normalizeEditedMask } from "./studio-mask-png.ts";
export function studioPersistenceEnabled():boolean { return process.env.STAIGER_STUDIO_PERSISTENCE === "enabled"; }
type Output={bytes:Buffer;sha256:string;width:number;height:number};
type Source=Extract<BrandingSourceAccess,{ok:true}>;
type Scope=PreviewScope & {mode:StudioAiMode};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const previewUrl=(machineId:string,sourceId:string,id:string)=>`/api/admin/media/${encodeURIComponent(sourceId)}/preview?machineId=${encodeURIComponent(machineId)}&variant=studio&derivativeId=${encodeURIComponent(id)}`;
export class StudioPersistenceError extends Error {constructor(readonly code:string,readonly status:number){super(code);}}
const fail=(code="studio_save_unavailable",status=503):never=>{throw new StudioPersistenceError(code,status);};
async function maskDimensions(mask:Buffer):Promise<{width:number;height:number}> {
  const meta=await sharp(mask,{limitInputPixels:MAX_EDITOR_PIXELS,failOn:"warning"}).metadata();
  const width=meta.width??0,height=meta.height??0;
  if(meta.format!=="png"||(meta.pages??1)!==1||!validEditorDimensions(width,height))return fail("studio_editor_size",422);
  return {width,height};
}
export async function persistStudioVersion(input:{access:StaffContext;scope:Scope;source:Source;settings:StudioRenderSettings;baseMask:Buffer;editedMask:Buffer|null;output:Output;previewSha:unknown;confirmUnclassified:boolean;confirmReview:boolean}) {
  if(!studioPersistenceEnabled())return fail("studio_persistence_disabled",503);
  if(!input.confirmReview||!canSaveStudioOutput(input.previewSha,input.output.sha256,input.output.width,input.output.height))return fail("studio_preview_changed",409);
  const {scope,output,settings,baseMask,editedMask}=input;
  const dims=await maskDimensions(baseMask);if(dims.width!==output.width||dims.height!==output.height)return fail("studio_editor_invalid",422);
  if(editedMask){const dims2=await maskDimensions(editedMask);if(dims2.width!==dims.width||dims2.height!==dims.height)return fail("studio_editor_invalid",422);}
  const logoSha256=sha256(input.source.logoBytes);
  let key:string;try{key=studioVersionKey({...scope,logoSha256,settings,baseMask,editedMask,outputSha256:output.sha256});}catch{return fail("studio_editor_size",422);}
  const objectKey=studioVersionObjectKey(scope.sourceId,key),service=createSupabaseServiceClient();
  const {data,error}=await service.rpc("phase123b3_reserve_studio_version",{
    p_actor_id:input.access.userId,p_actor_aal:input.access.aal,p_machine_id:scope.machineId,p_source_id:scope.sourceId,p_source_sha256:scope.sourceSha256,
    p_studio_key:key,p_settings:settings,p_model_sha256:STUDIO_AI_IDENTITIES[scope.mode].sha256,p_output_sha256:output.sha256,p_byte_size:output.bytes.length,p_width:output.width,p_height:output.height,
    p_mode:scope.mode,p_base_png:baseMask.toString("base64"),p_edit_png:editedMask?.toString("base64")??null,p_logo_sha256:logoSha256,p_confirm_unclassified:input.confirmUnclassified,
  });
  if(error||!Array.isArray(data)||!data[0])return fail(error?.code==="54000"?"studio_version_limit":error?.code==="42501"?"not_found":error?.code==="22023"?"source_not_eligible":"studio_save_unavailable",error?.code==="54000"?409:error?.code==="42501"?404:error?.code==="22023"?422:503);
  const row=data[0] as {asset_id:string;operation_token:string|null;storage_bucket:string;storage_key:string;processing_status:string;sha256:string;was_existing:boolean};
  if(!uuid.test(row.asset_id)||row.storage_bucket!=="machine-images"||row.storage_key!==objectKey||row.sha256!==output.sha256)return fail();
  const store=service.storage.from("machine-images");
  if(["review","ready"].includes(row.processing_status)){
    const verified=await verifyStoredBrandingObject({store,path:objectKey,expectedByteSize:output.bytes.length,expectedSha256:output.sha256});
    if(!verified.ok)return fail("saved_version_unavailable");
  }else{
    if(!row.operation_token||!uuid.test(row.operation_token)||!["queued","failed"].includes(row.processing_status))return fail("save_incomplete");
    const verified=await uploadAndVerifyBrandingObject({store,path:objectKey,expectedBytes:output.bytes,expectedSha256:output.sha256});
    if(!verified.ok)return fail("save_incomplete");
    const {error:completeError}=await service.rpc("phase123b3_complete_studio_version",{p_operation_token:row.operation_token,p_asset_id:row.asset_id,p_verified_sha256:verified.sha256,p_verified_byte_size:verified.byteSize});
    if(completeError)return fail("save_incomplete");
  }
  return {derivativeId:row.asset_id,previewUrl:previewUrl(scope.machineId,scope.sourceId,row.asset_id),published:false,idempotent:row.was_existing};
}
export async function reopenStudioVersion(input:{access:StaffContext;machineId:string;sourceId:string;derivativeId:string;source:Source}) {
  if(!studioPersistenceEnabled())return fail("studio_persistence_disabled",503);
  if(!uuid.test(input.derivativeId))return fail("not_found",404);
  const {data,error}=await input.access.client.rpc("phase123b3_open_studio_version",{p_machine_id:input.machineId,p_source_id:input.sourceId,p_derivative_id:input.derivativeId}).maybeSingle();
  if(error)return fail();if(!data)return fail("not_found",404);
  const row=data as unknown as {asset_id:string;ai_mode:unknown;settings:unknown;source_sha256:string;base_png:unknown;edited_png:unknown;base_sha256:unknown;edited_sha256:unknown;output_sha256:string;byte_size:number;storage_key:string};
  if(row.asset_id!==input.derivativeId||!isStudioAiMode(row.ai_mode)||row.source_sha256!==input.source.source.sha256.trim().toLowerCase()||!isDigest(row.output_sha256)||!Number.isSafeInteger(Number(row.byte_size))||Number(row.byte_size)<1||Number(row.byte_size)>20*1024*1024||!/^studio\/[0-9a-f-]{36}\/[0-9a-f]{64}\.webp$/.test(row.storage_key)||!row.storage_key.startsWith(`studio/${input.sourceId}/`))return fail("saved_version_unavailable");
  const settings=validateStudioRenderSettings(row.settings),baseMask=decodeStoredMask(row.base_png,row.base_sha256);
  await maskDimensions(baseMask);
  const editedMask=row.edited_png===null?null:decodeStoredMask(row.edited_png,row.edited_sha256);
  if(editedMask)await normalizeEditedMask(editedMask.toString("base64"),baseMask);
  const service=createSupabaseServiceClient();const verified=await verifyStoredBrandingObject({store:service.storage.from("machine-images"),path:row.storage_key,expectedByteSize:Number(row.byte_size),expectedSha256:row.output_sha256});
  if(!verified.ok)return fail("saved_version_unavailable");
  return {baseMask,editedMask,aiMode:row.ai_mode,settings,outputSha256:row.output_sha256,previewUrl:previewUrl(input.machineId,input.sourceId,row.asset_id),derivativeId:row.asset_id};
}
