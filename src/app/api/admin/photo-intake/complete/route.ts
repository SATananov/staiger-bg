import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {createHash} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {getStaffAccess} from "@/lib/admin/access";

import {machineAllowed} from "@/app/admin/staff/machine-access-check";
import {photoOffice,photoRead,photoWrite,photoStore,photoUuid,type PhotoBatch} from "@/lib/admin/photo-intake-storage";

export const runtime="nodejs";
const reply=(status:number,error?:string)=>NextResponse.json(error?{error}:{ok:true},{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:NextRequest){
  if (!isAllowedAdminMutationOrigin(req)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const a=await getStaffAccess("content:draft");
 if(!a.ok||a.context.aal!=="aal2"||!await photoOffice(a.context)||!await machineAllowed(a.context,"media"))return reply(403,"forbidden");
 try{
  const body=await req.json();
  const {batchId,machineId,assets}=body;
  if(typeof batchId!=="string"||!photoUuid.test(batchId)||typeof machineId!=="string"||!photoUuid.test(machineId)||
    !Array.isArray(assets)||assets.length<1||assets.length>10||
    assets.some(x=>!x||!Number.isInteger(x.slot)||x.slot<1||x.slot>10||typeof x.id!=="string"||!photoUuid.test(x.id))||
    new Set(assets.map(x=>x.slot)).size!==assets.length)return reply(400,"invalid");
  const batch=await photoRead<PhotoBatch>("queue/"+batchId+".json");
  if(!batch||!photoUuid.test(batch.actor)||assets.some(x=>x.slot>(batch.count??0)))return reply(404,"not_found");
  if(await photoRead("reviews/"+batchId+".json"))return reply(409,"already_reviewed");
  const {data:machine,error:machineError}=await a.context.client.from("machines").select("id,publication_status,deleted_at").eq("id",machineId).maybeSingle();
  if(machineError||!machine||machine.deleted_at||machine.publication_status!=="draft")return reply(409,"draft_required");
  for(const entry of assets as {slot:number;id:string}[]){
   const [original,asset,association]=await Promise.all([
    photoStore().download(`uploads/${batch.actor}/${batchId}/${entry.slot}`),
    a.context.client.from("media_assets").select("id,sha256,ingest_recovery_status").eq("id",entry.id).maybeSingle(),
    a.context.client.from("machine_media").select("media_id").eq("machine_id",machineId).eq("media_id",entry.id).is("deleted_at",null).maybeSingle()
   ]);
   if(original.error||!original.data||asset.error||!asset.data||association.error||!association.data||
      asset.data.ingest_recovery_status!=="ready")return reply(409,"verification_failed");
   const hash=createHash("sha256").update(Buffer.from(await original.data.arrayBuffer())).digest("hex");
   if(hash!==asset.data.sha256)return reply(409,"hash_mismatch");
  }
  const saved=await photoWrite("reviews/"+batchId+".json",{
   status:"approved",note:"Добавени към машинна чернова.",by:a.context.userId,at:new Date().toISOString(),machineId,assets
  });
  return saved?reply(200):reply(409,"review_conflict");
 }catch{return reply(503,"unavailable");}
}
