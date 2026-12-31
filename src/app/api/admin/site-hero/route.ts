import { isAllowedAdminMutationOrigin } from "@/lib/security/admin-origin";
import {randomUUID} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import sharp from "sharp";
import {requireRequestAccess,type StaffContext} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {heroImageKey,validHero} from "@/lib/site-content/hero-content";
import {revalidatePath} from "next/cache";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
const fail=(error:string,status=400)=>NextResponse.json({error},{status,headers});

async function heroAllowed(staff:StaffContext, action:"read"|"edit"|"publish") {
 const keys=action==="read"?["site.hero.read"]:["site.hero.read","site.hero."+action];
 const results=await Promise.all(keys.map(p_key=>staff.client.rpc("staff_v6_site_check",{p_key})));
 return results.every(({data,error})=>!error&&data===true);
}
export async function GET(request:NextRequest){
 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 if(!await heroAllowed(access.context,"read"))return fail("forbidden",403);
 const key=request.nextUrl.searchParams.get("key");
 if(!key||!heroImageKey.test(key))return fail("invalid");
 try{
  const {data,error}=await createSupabaseServiceClient().storage.from("site-hero").download(key);
  if(error||!data)return fail("not_found",404);
  return new NextResponse(await data.arrayBuffer(),{headers:{...headers,"Content-Type":"image/webp"}});
 }catch{return fail("unavailable",503);}
}
export async function POST(request:NextRequest){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 const access=await requireRequestAccess("content:draft");
 if(!access.ok)return fail("forbidden",access.status);
 if(!await heroAllowed(access.context,"edit"))return fail("forbidden",403);
 if(Number(request.headers.get("content-length")??0)>9*1024*1024)return fail("too_large",413);
 try{
  const file=(await request.formData()).get("file");
  if(!(file instanceof File)||file.size<1||file.size>8*1024*1024)return fail("invalid");
  const image=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000,failOn:"error"});
  const meta=await image.metadata();
  if(!["jpeg","png","webp"].includes(meta.format??"")||!meta.width||!meta.height)return fail("invalid_image",422);
  const bytes=await image.rotate().resize({width:2000,height:1400,fit:"inside",withoutEnlargement:true}).webp({quality:84}).toBuffer();
  if(bytes.length>5*1024*1024)return fail("too_large",413);
  const key="hero/"+randomUUID()+".webp";
  const {error}=await createSupabaseServiceClient().storage.from("site-hero").upload(key,bytes,{contentType:"image/webp",upsert:false});
  return error?fail("upload_failed",503):NextResponse.json({key},{headers});
 }catch{return fail("invalid_image",422);}
}
export async function PUT(request:NextRequest){
  if (!isAllowedAdminMutationOrigin(request)) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });


 try{
  const body=await request.json() as {action?:string;version?:number;content?:unknown;restoreVersion?:number};
  if(!["save","publish","restore"].includes(body.action??"")||!Number.isSafeInteger(body.version)||Number(body.version)<0)return fail("invalid");
  const access=await requireRequestAccess(body.action==="publish"||body.action==="restore"?"content:publish":"content:draft");
  if(!access.ok)return fail("forbidden",access.status);
  if(!await heroAllowed(access.context,body.action==="save"?"edit":"publish"))return fail("forbidden",403);
  if(body.action==="save"&&!validHero(body.content))return fail("invalid");
  if(body.action==="restore"&&(!Number.isSafeInteger(body.restoreVersion)||Number(body.restoreVersion)<1))return fail("invalid");
  const {data,error}=await access.context.client.rpc("site_hero_admin",{p_action:body.action,p_version:body.version,
   p_content:body.action==="save"?body.content:null,p_restore:body.action==="restore"?body.restoreVersion:null});
  if(error)return fail(error.code==="40001"?"conflict":"save_failed",error.code==="40001"?409:400);
  if(body.action==="publish")revalidatePath("/[locale]","page");
  return NextResponse.json(data,{headers});
 }catch{return fail("invalid");}
}
