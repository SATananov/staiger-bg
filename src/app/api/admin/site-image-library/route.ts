import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {randomUUID} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import sharp from "sharp";
import {requireRequestAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});

const keyPattern=/^library\/[0-9a-f-]{36}\.webp$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(req:NextRequest){
 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 const id=req.nextUrl.searchParams.get("id");
 try{
  if(!id){
   const {data,error}=await access.context.client.rpc("site_image_library_admin",{p_action:"list",p_id:null,p_title:null,p_key:null,p_scope:null});
   return error?fail("unavailable",503):NextResponse.json(data,{headers});
  }
  if(!uuid.test(id))return fail("invalid");
  const {data,error}=await access.context.client.rpc("site_image_library_admin",{p_action:"get",p_id:id,p_title:null,p_key:null,p_scope:null});
  const key=(data as {key?:string}|null)?.key;
  if(error||!key||!keyPattern.test(key))return fail("not_found",404);
  const {data:blob,error:e}=await createSupabaseServiceClient().storage.from("site-image-library").download(key);
  if(e||!blob)return fail("not_found",404);
  return new NextResponse(await blob.arrayBuffer(),{headers:{...headers,"Content-Type":"image/webp"}});
 }catch{return fail("unavailable",503);}
}
export async function POST(req:NextRequest){
  if (!isAllowedAdminMutationOrigin(req)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 if(Number(req.headers.get("content-length")??0)>9*1024*1024)return fail("too_large",413);
 try{
  const form=await req.formData(),file=form.get("file"),title=String(form.get("title")??"").trim();
  const rawScope=String(form.get("scope")??""),scope=rawScope||null;
  if(scope&&!/^[a-z0-9-]{1,80}$/.test(scope))return fail("invalid_scope");
  if(!(file instanceof File)||file.size<1||file.size>8*1024*1024||!title||title.length>160)return fail("invalid");
  const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000,failOn:"error"});
  const meta=await image.metadata();
  if(!["jpeg","png","webp"].includes(meta.format??"")||!meta.width||!meta.height)return fail("invalid_image",422);
  const bytes=await image.rotate().resize({width:2000,height:1400,fit:"inside",withoutEnlargement:true}).webp({quality:84}).toBuffer();
  if(bytes.length>5*1024*1024)return fail("too_large",413);
  const key="library/"+randomUUID()+".webp",storage=createSupabaseServiceClient().storage.from("site-image-library");
  const upload=await storage.upload(key,bytes,{contentType:"image/webp",upsert:false});
  if(upload.error)return fail("upload_failed",503);
  const {data,error}=await access.context.client.rpc("site_image_library_admin",{p_action:"add",p_id:null,p_title:title,p_key:key,p_scope:scope});
  if(error){await storage.remove([key]);return fail("save_failed",503);}
  const row=data as {id:string;title:string;createdAt:string;scope:string|null};
  return NextResponse.json({id:row.id,title:row.title,createdAt:row.createdAt,scope:row.scope},{headers});
 }catch{return fail("invalid_image",422);}
}
export async function DELETE(req:NextRequest){
  if (!isAllowedAdminMutationOrigin(req)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const access=await requireRequestAccess("content:publish");
 if(!access.ok)return fail("forbidden",access.status);
 try{
  const {id}=await req.json() as {id?:string};
  if(!id||!uuid.test(id))return fail("invalid");
  const {data,error}=await access.context.client.rpc("site_image_library_admin",{p_action:"delete",p_id:id,p_title:null,p_key:null,p_scope:null});
  const key=(data as {key?:string}|null)?.key;
  if(error||!key||!keyPattern.test(key))return fail("delete_failed",400);
  const removed=await createSupabaseServiceClient().storage.from("site-image-library").remove([key]);
  return NextResponse.json({ok:true,storageRemoved:!removed.error},{headers});
 }catch{return fail("delete_failed",503);}
}
