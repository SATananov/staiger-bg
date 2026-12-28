"use server";
import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {defaultPages} from "@/lib/site-content/defaults";
import {isPageSlug,pageLocales,parsePageContent,type PageContent} from "@/lib/site-content/model";

export async function sitePageAction(form:FormData):Promise<void> {
 const requestedAction=String(form.get("action")??"");
 const action=requestedAction==="load-approved"?"save":requestedAction;
 const staff=await requireStaffPage(action==="publish"?"content:publish":"content:draft");
 await requirePagesAccess(staff);
 if(!await pagesAllowed(staff,action==="publish"?"publish":"edit"))redirect("/admin/denied");
 const slug=String(form.get("slug")??"");
 if(!isPageSlug(slug))redirect("/admin/workspace/pages");
 const finish=(result:string):never=>redirect("/admin/workspace/pages/"+slug+"?result="+result);
 const rawVersion=String(form.get("version")??"");
 const version=Number(rawVersion);
 if((requestedAction==="load-approved"&&slug!=="about")||!["save","publish"].includes(action)||!/^\d+$/.test(rawVersion)||!Number.isSafeInteger(version)||version>=2147483647)finish("invalid");
 let content:PageContent|null=null;
 if(requestedAction==="load-approved") {
  content=defaultPages.about;
 } else if(action==="save") {
  const raw:Record<string,unknown>={};
  for(const locale of pageLocales) {
   raw[locale]={title:form.get(locale+".title"),lead:form.get(locale+".lead"),
    sections:Array.from({length:slug==="about"&&form.get("sectionCount")==="7"?7:3},(_,i)=>i).map(i=>({heading:form.get(locale+"."+i+".heading"),body:form.get(locale+"."+i+".body")}))};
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
