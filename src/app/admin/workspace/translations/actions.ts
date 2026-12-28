"use server";
import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {isPageSlug,parsePageContent,pageLocales} from "@/lib/site-content/model";

export async function translationAction(form:FormData):Promise<void>{
 const action=String(form.get("action")??"");
 const staff=await requireStaffPage(action==="publish"?"content:publish":"content:draft");
 await requirePagesAccess(staff);
 if(!await pagesAllowed(staff,action==="publish"?"publish":"edit"))redirect("/admin/denied");
 const slug=String(form.get("slug")??"");
 if(!isPageSlug(slug))redirect("/admin/workspace/translations");
 const finish=(result:string):never=>redirect("/admin/workspace/translations?lang="+encodeURIComponent(String(form.get("lang")??"en"))+"&page="+slug+"&result="+result);
 const raw=String(form.get("version")??"");
 const version=Number(raw);
 if(!["save","publish"].includes(action)||!/^\d+$/.test(raw)||!Number.isSafeInteger(version)||version>=2147483647)finish("invalid");
 let content=null;
 if(action==="save"){
  try{content=parsePageContent(JSON.parse(String(form.get("content")??"")));}catch{finish("invalid");}
  if(!content)finish("invalid");
 }
 const {error}=await staff.client.rpc("admin_site_page",{p_action:action,p_slug:slug,p_version:version,p_content:content});
 if(error)finish(error.code==="40001"?"conflict":"error");
 if(action==="publish")for(const locale of pageLocales)revalidatePath("/"+locale+"/"+slug);
 finish(action==="save"?"saved":"published");
}
