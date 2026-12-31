import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {NextResponse,type NextRequest} from "next/server";
import {randomUUID} from "node:crypto";
import sharp from "sharp";
import {getStaffAccess} from "@/lib/admin/access";

import {PHOTO_BUCKET,photoUuid,photoStorage,photoStore,photoOffice,photoGranted,photoRead,photoWrite,photoReady,type PhotoBatch} from "@/lib/admin/photo-intake-storage";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(req:NextRequest){
 const a=await getStaffAccess();
 if(!a.ok||!await photoOffice(a.context)||!await photoReady())return reply({error:"forbidden"},403);
 const batch=req.nextUrl.searchParams.get("batch")??"",slot=Number(req.nextUrl.searchParams.get("slot"));
 if(!photoUuid.test(batch)||!Number.isInteger(slot)||slot<1||slot>10)return reply({error:"invalid"},400);
 const meta=await photoRead<PhotoBatch>("queue/"+batch+".json");
 if(!meta||!photoUuid.test(meta.actor)||slot>(meta.count??0))return reply({error:"not_found"},404);
 const {data,error}=await photoStore().download("uploads/"+meta.actor+"/"+batch+"/"+slot);
 if(error||!data)return reply({error:"not_found"},404);
 const mime=["image/jpeg","image/png","image/webp"].includes(data.type)?data.type:"application/octet-stream";
 const inline=req.nextUrl.searchParams.get("preview")==="1"&&mime!=="application/octet-stream";
 return new NextResponse(data,{headers:{...headers,"Content-Type":mime,"Content-Security-Policy":"default-src 'none'; sandbox",
  "Content-Disposition":(inline?"inline":"attachment")+'; filename="photo-'+slot+'"' }});
}
export async function POST(req:NextRequest){
  if (!isAllowedAdminMutationOrigin(req)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const a=await getStaffAccess();
 if(!a.ok||a.context.aal!=="aal2")return reply({error:"forbidden"},403);
 const staff=a.context;
 try{
  if(req.headers.get("content-type")?.startsWith("multipart/form-data")){
   if(Number(req.headers.get("content-length")??0)>5500000)return reply({error:"too_large"},413);
   if(!await photoReady()||!await photoGranted(staff.userId))return reply({error:"forbidden"},403);
   const form=await req.formData(),batch=String(form.get("batch")??""),slot=Number(form.get("slot")),file=form.get("file");
   if(!photoUuid.test(batch)||!Number.isInteger(slot)||slot<1||slot>10||!(file instanceof File)||file.size<1||file.size>5242880)return reply({error:"invalid"},400);
   const draft=await photoRead<PhotoBatch>("drafts/"+staff.userId+"/"+batch+".json");
   if(!draft||draft.actor!==staff.userId||await photoRead("queue/"+batch+".json"))return reply({error:"forbidden"},403);
   const bytes=Buffer.from(await file.arrayBuffer()),image=sharp(bytes,{limitInputPixels:40000000,failOn:"error"});
   const meta=await image.metadata();
   if(!["jpeg","png","webp"].includes(meta.format??"")||!meta.width||!meta.height)return reply({error:"invalid_image"},422);
   await image.stats();
   const mime=meta.format==="jpeg"?"image/jpeg":meta.format==="png"?"image/png":"image/webp";
   const {error}=await photoStore().upload("uploads/"+staff.userId+"/"+batch+"/"+slot,bytes,{contentType:mime,upsert:false});
   return error?reply({error:"upload_conflict"},409):reply({ok:true});
  }
  const b=await req.json() as {action?:string;batch?:string;reference?:string;note?:string;source?:string;target?:string;enabled?:boolean};
  if(b.action==="setup"){
   if(!staff.roles.includes("owner"))return reply({error:"forbidden"},403);
   const storage=photoStorage();
   const existing=await storage.getBucket(PHOTO_BUCKET);
   if(existing.data)return !existing.data.public?reply({ok:true}):reply({error:"public_bucket"},409);
   const {error}=await storage.createBucket(PHOTO_BUCKET,{public:false,fileSizeLimit:5242880});
   return error?reply({error:"setup_failed"},503):reply({ok:true});
  }
  if(!await photoReady())return reply({error:"setup_required"},409);
  if(b.action==="create"||b.action==="submit"){
   if(!await photoGranted(staff.userId))return reply({error:"forbidden"},403);
   if(b.action==="create"){
    const reference=typeof b.reference==="string"?b.reference.trim():"",note=typeof b.note==="string"?b.note:"";
    if(!reference||reference.length>160||note.length>1000)return reply({error:"invalid"},400);
    const source=typeof b.source==="string"?b.source:"unknown";
    if(!["base","dealer","site","other","unknown"].includes(source))return reply({error:"invalid"},400);
    const id=randomUUID(),draft:PhotoBatch={id,actor:staff.userId,reference,note,source,created:new Date().toISOString()};
    return await photoWrite("drafts/"+staff.userId+"/"+id+".json",draft)?reply({id}):reply({error:"save_failed"},503);
   }
   if(!photoUuid.test(b.batch??""))return reply({error:"invalid"},400);
   const draft=await photoRead<PhotoBatch>("drafts/"+staff.userId+"/"+b.batch+".json");
   if(!draft||draft.actor!==staff.userId)return reply({error:"forbidden"},403);
   const {data,error}=await photoStore().list("uploads/"+staff.userId+"/"+b.batch,{limit:11});
   const slots=(data??[]).map(x=>Number(x.name)).sort((x,y)=>x-y);
   if(error||!slots.length||slots.length>10||slots.some((n,i)=>n!==i+1))return reply({error:"files_missing"},400);
   const saved=await photoWrite("queue/"+b.batch+".json",{...draft,count:slots.length,status:"submitted"},false);
   return saved?reply({id:b.batch}):reply({error:"already_submitted_or_failed"},409);
  }
  if(b.action==="grant"){
   if(!staff.roles.includes("owner")||!photoUuid.test(b.target??"")||typeof b.enabled!=="boolean")return reply({error:"forbidden"},403);
   const {data,error}=await staff.client.rpc("admin_v3_staff_list");
   if(error||!Array.isArray(data)||!data.some(r=>r.user_id===b.target&&!r.disabled_at))return reply({error:"invalid_target"},400);
   if(b.enabled)return await photoWrite("grants/"+b.target+".json",{enabled:true,by:staff.userId},true)?reply({ok:true}):reply({error:"save_failed"},503);
   const {error:removeError}=await photoStore().remove(["grants/"+b.target+".json"]);
   return removeError?reply({error:"remove_failed"},503):reply({ok:true});
  }
  if(b.action==="return"){
   if(!await photoOffice(staff)||!photoUuid.test(b.batch??""))return reply({error:"forbidden"},403);
   const batch=await photoRead<PhotoBatch>("queue/"+b.batch+".json");
   if(!batch||await photoRead("reviews/"+b.batch+".json"))return reply({error:"already_reviewed_or_missing"},409);
   const note=typeof b.note==="string"?b.note:"";
   if(!note.trim()||note.length>1000)return reply({error:"invalid"},400);
   const saved=await photoWrite("reviews/"+b.batch+".json",{status:"returned",note,by:staff.userId,at:new Date().toISOString()});
   return saved?reply({ok:true}):reply({error:"review_conflict"},409);
  }
  return reply({error:"invalid"},400);
 }catch{return reply({error:"unavailable"},503);}
}
