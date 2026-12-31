import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {NextResponse,type NextRequest} from "next/server";
import sharp from "sharp";
import {requireRequestAccess,type StaffContext} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {validBranding} from "@/lib/site-branding/branding";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});

async function brandingAllowed(staff:StaffContext, action:"read"|"edit"|"publish") {
 const keys=action==="read"?["site.branding.read"]:["site.branding.read","site.branding."+action];
 const results=await Promise.all(keys.map(p_key=>staff.client.rpc("staff_v6_site_check",{p_key})));
 return results.every(({data,error})=>!error&&data===true);
}
const validKey=(v:unknown)=>v===null||(typeof v==="string"&&/^branding\/[0-9a-f-]{36}\.webp$/.test(v));
export async function POST(request:NextRequest){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 if(Number(request.headers.get("content-length")??0)>5*1024*1024)return fail("too_large",413);
 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 if(!await brandingAllowed(access.context,"edit"))return fail("forbidden",403);
 try{
  if(request.headers.get("content-type")?.split(";")[0]?.trim()==="application/json"){
   const body=await request.json() as {action?:string};
   if(body.action!=="use-project-logo")return fail("invalid");
   const original=await readFile(join(process.cwd(),"public","images","brand","logo-master-white.svg"));
   const bytes=await sharp(original,{limitInputPixels:16000000}).resize({width:1600,height:800,fit:"inside",withoutEnlargement:false}).webp({quality:95}).toBuffer();
   const key="branding/"+randomUUID()+".webp";
   const {error}=await createSupabaseServiceClient().storage.from("site-showcase").upload(key,bytes,{contentType:"image/webp",upsert:false});
   if(error)return fail("upload_failed",503);
   return NextResponse.json({logoKey:key},{headers});
  }
  const form=await request.formData(),file=form.get("file");
  if(!(file instanceof File)||file.size<1||file.size>4*1024*1024)return fail("invalid_file");
  const source=Buffer.from(await file.arrayBuffer());
  const text=source.toString("utf8");
  const input=sharp(source,{limitInputPixels:16000000,failOn:"error"});
  const meta=await input.metadata();
  if(meta.format==="svg"&&(/<!|&|<\s*(script|foreignObject|image|iframe|style)\b|\bon[a-z]+\s*=|@import|url\s*\(|(?:href|src)\s*=/i.test(text)))return fail("unsafe_svg",422);
  if(!["png","webp","jpeg","svg"].includes(meta.format??"")||!meta.width||!meta.height)return fail("invalid_image",422);
  const bytes=await input.rotate().resize({width:1600,height:800,fit:"inside",withoutEnlargement:true}).webp({quality:95}).toBuffer();
  const key="branding/"+randomUUID()+".webp";
  const storage=createSupabaseServiceClient().storage.from("site-showcase");
  const {error}=await storage.upload(key,bytes,{contentType:"image/webp",upsert:false});
  if(error)return fail("upload_failed",503);
  // Upload creates a private candidate. Saving the draft explicitly attaches it.
  return NextResponse.json({logoKey:key},{headers});
 }catch{return fail("invalid_image",422);}
}
export async function PUT(request:NextRequest){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const permission="content:draft";
 const access=await requireRequestAccess(permission);
 if(!access.ok)return fail("forbidden",access.status);
 if(!await brandingAllowed(access.context,"read"))return fail("forbidden",403);
 try{
  const body=await request.json() as {action?:string;version?:number;content?:{settings:unknown;logoKey:unknown}};
  if(!["save","publish"].includes(body.action??"")||!Number.isSafeInteger(body.version)||Number(body.version)<0)return fail("invalid");
  if(body.action==="publish"){
   if(!await brandingAllowed(access.context,"publish"))return fail("forbidden",403);
   const publish=await requireRequestAccess("content:publish");
   if(!publish.ok)return fail("forbidden",publish.status);
  }else if(!await brandingAllowed(access.context,"edit")||!body.content||!validBranding(body.content.settings)||!validKey(body.content.logoKey)||
   (body.content.settings.enabled&&!body.content.logoKey))return fail("invalid");
  if(body.action==="save"&&body.content?.logoKey){
   const {data,error}=await createSupabaseServiceClient().storage.from("site-showcase").download(String(body.content.logoKey));
   if(error||!data)return fail("logo_missing",422);
  }
  const {data,error}=await access.context.client.rpc("site_branding_admin",{p_action:body.action,p_content:body.action==="save"?body.content:null,p_version:body.version});
  if(error)return fail(error.code==="40001"?"conflict":"save_failed",error.code==="40001"?409:503);
  return NextResponse.json(data,{headers});
 }catch{return fail("invalid");}
}
