"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {isPageSlug,pageLocales,parsePageContent,type PageContent} from "@/lib/site-content/model";

export async function sitePageAction(form:FormData):Promise<void> {
 const action=String(form.get("action")??"");
 const staff=await requireStaffPage(action==="publish"?"content:publish":"content:draft");
 const slug=String(form.get("slug")??"");
 if(!isPageSlug(slug))redirect("/admin/workspace/pages");
 const finish=(result:string):never=>redirect("/admin/workspace/pages/"+slug+"?result="+result);
 const rawVersion=String(form.get("version")??"");
 const version=Number(rawVersion);
 if(!["save","publish"].includes(action)||!/^\d+$/.test(rawVersion)||!Number.isSafeInteger(version)||version>=2147483647)finish("invalid");
 let content:PageContent|null=null;
 if(action==="save") {
  const raw:Record<string,unknown>={};
  for(const locale of pageLocales) {
   raw[locale]={title:form.get(locale+".title"),lead:form.get(locale+".lead"),
    sections:[0,1,2].map(i=>({heading:form.get(locale+"."+i+".heading"),body:form.get(locale+"."+i+".body")}))};
  }
  content=parsePageContent(raw);
  if(!content)finish("invalid");
 }
 const {error}=await staff.client.rpc("admin_site_page",{p_action:action,p_slug:slug,p_version:version,p_content:content});
 if(error)finish(error.code==="40001"?"conflict":"error");
 if(action==="publish") {
  for(const locale of pageLocales)revalidatePath("/"+locale+"/"+slug);
  revalidatePath("/admin/workspace/pages/"+slug);
 }
 finish(action==="publish"?"published":"saved");
}
