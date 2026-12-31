"use server";
import {randomUUID} from "node:crypto";
import sharp from "sharp";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {validSlug,validContent,descriptionsReady,type CustomContent} from "@/lib/custom-pages/model";
import {locales} from "@/config/locales";
async function access(publish=false){
 const staff=await requireStaffPage(publish?"content:publish":"content:draft");
 await requirePagesAccess(staff);
 if(!await pagesAllowed(staff,publish?"publish":"edit"))redirect("/admin/denied");
 return staff;
}
export async function createPage(form:FormData):Promise<void>{
 const staff=await access();
 const slug=String(form.get("slug")??"").trim().toLowerCase();
 const title=String(form.get("title")??"").trim();
 if(!validSlug(slug)||!title||title.length>100)redirect("/admin/workspace/pages/custom/new?error=invalid");
 const {error}=await staff.client.rpc("custom_page_admin",{p_action:"create",p_slug:slug,p_content:{cover:"",texts:Object.fromEntries(locales.map(l=>[l,{title:l==="bg"?title:"",lead:"",body:""}]))},p_version:0});
 if(error)redirect("/admin/workspace/pages/custom/new?error="+(error.code==="23505"?"exists":"save"));
 revalidatePath("/admin/workspace/pages");
 redirect("/admin/workspace/pages/custom/"+slug);
}
export async function savePage(slug:string,version:number,content:CustomContent,publish:boolean):Promise<{error?:string;version?:number}>{
 const staff=await access(publish);
 if(!validSlug(slug)||!Number.isSafeInteger(version)||!validContent(content,publish))return {error:"Проверете адреса, заглавията и езиците."};
 if(publish&&!descriptionsReady(content))return {error:"Добавете описания на четирите езика или отбележете снимките като декоративни."};
 const {data,error}=await staff.client.rpc("custom_page_admin",{p_action:publish?"publish":"save",p_slug:slug,p_content:publish?null:content,p_version:version});
 if(error)return {error:error.code==="40001"?"Има по-нова версия. Презаредете страницата.":"Записът не успя."};
 if(publish)for(const l of locales)revalidatePath("/"+l+"/"+slug);
 revalidatePath("/admin/workspace/pages");
 return {version:Number(data.version)};
}
export async function uploadCover(form:FormData):Promise<{cover?:string;error?:string}>{
 await access();
 const file=form.get("file");
 if(!(file instanceof File)||!file.size||file.size>1024*1024)return {error:"Изберете снимка до 1 MB."};
 try{
  const img=sharp(Buffer.from(await file.arrayBuffer()),{limitInputPixels:40000000,failOn:"error"});
  const meta=await img.metadata();
  if(!["jpeg","png","webp"].includes(meta.format??""))return {error:"Използвайте JPG, PNG или WebP."};
  const bytes=await img.rotate().resize({width:2000,height:1400,fit:"inside",withoutEnlargement:true}).webp({quality:84}).toBuffer();
  const id=randomUUID();
  const {error}=await createSupabaseServiceClient().storage.from("site-image-library").upload("custom-pages/"+id+".webp",bytes,{contentType:"image/webp",upsert:false});
  return error?{error:"Качването не успя."}:{cover:"upload:"+id};
 }catch{return {error:"Невалидна снимка."};}
}
