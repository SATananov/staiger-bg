import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {randomUUID} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import sharp from "sharp";
import {requireRequestAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {isShowcaseSlot,showcaseKeyPattern} from "@/lib/site-content/showcase";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});

export async function GET(request:NextRequest) {
 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 const slot=request.nextUrl.searchParams.get("slot");
 const variant=request.nextUrl.searchParams.get("variant")??"draft";
 if(!slot||!isShowcaseSlot(slot)||!["draft","published"].includes(variant))return fail("invalid");
 try {
  const {data,error}=await access.context.client.rpc("admin_showcase_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
  const record=data as {draft?:boolean;published?:boolean;version?:number}|null;
  if(error||!record||!record[variant as "draft"|"published"])return fail("not_found",404);
  // The key stays server-side. The guarded RPC returns it only for staff previews.
  const keyResult=await access.context.client.rpc("admin_showcase_photo_key",{p_slot:slot,p_variant:variant});
  if(keyResult.error||typeof keyResult.data!=="string"||!showcaseKeyPattern.test(keyResult.data))return fail("not_found",404);
  const {data:blob,error:downloadError}=await createSupabaseServiceClient().storage.from("site-showcase").download(keyResult.data);
  if(downloadError||!blob)return fail("not_found",404);
  return new NextResponse(await blob.arrayBuffer(),{headers:{...headers,"Content-Type":"image/webp"}});
 } catch {return fail("unavailable",503);}
}
export async function POST(request:NextRequest) {
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 if(Number(request.headers.get("content-length")??0)>9*1024*1024)return fail("too_large",413);
 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 try {
  const form=await request.formData(),file=form.get("file"),slot=String(form.get("slot")??"");
  const raw=String(form.get("version")??""),version=Number(raw);
  if(!isShowcaseSlot(slot)||!/^\d+$/.test(raw)||!Number.isSafeInteger(version)||version>=2147483647||
   !(file instanceof File)||file.size<1||file.size>8*1024*1024)return fail("invalid");
  const bytes=Buffer.from(await file.arrayBuffer());
  const image=sharp(bytes,{limitInputPixels:40000000,failOn:"error"});
  const meta=await image.metadata();
  if(!["jpeg","png","webp"].includes(meta.format??"")||!meta.width||!meta.height)return fail("invalid_image",422);
  const output=await image.rotate().resize({width:1600,height:1200,fit:"inside",withoutEnlargement:true}).webp({quality:82}).toBuffer();
  if(output.length>2097152)return fail("too_large",413);
  const key="showcase/"+randomUUID()+".webp",storage=createSupabaseServiceClient().storage.from("site-showcase");
  const uploaded=await storage.upload(key,output,{contentType:"image/webp",upsert:false});
  if(uploaded.error)return fail("upload_failed",503);
  const {data,error}=await access.context.client.rpc("admin_showcase_photo",{p_action:"save",p_slot:slot,p_version:version,p_key:key});
  if(error) {await storage.remove([key]);return fail(error.code==="40001"?"conflict":"save_failed",error.code==="40001"?409:503);}
  return NextResponse.json(data,{headers});
 } catch {return fail("invalid_image",422);}
}
export async function PUT(request:NextRequest) {
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const access=await requireRequestAccess("content:publish");
 if(!access.ok)return fail("forbidden",access.status);
 try {
  const body=await request.json() as {slot?:string;version?:number;action?:string};
  if(!body.slot||!isShowcaseSlot(body.slot)||!Number.isSafeInteger(body.version)||!["publish","remove"].includes(body.action??""))return fail("invalid");
  const {data,error}=await access.context.client.rpc("admin_showcase_photo",{p_action:body.action,p_slot:body.slot,p_version:body.version,p_key:null});
  if(error)return fail(error.code==="40001"?"conflict":"save_failed",error.code==="40001"?409:400);
  return NextResponse.json(data,{headers});
 } catch {return fail("invalid");}
}
