"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {locales} from "@/config/locales";
import {validHoliday} from "@/lib/holiday/model";
export async function publishHoliday(form:FormData):Promise<void>{
 const staff=await requireStaffPage("content:publish");
 const finish=(r:string):never=>redirect("/admin/workspace/pages/holiday?result="+r);
 const version=Number(form.get("version"));
 const greeting=Object.fromEntries(locales.map(l=>[l,String(form.get("greeting."+l)??"").trim()]));
 const message=Object.fromEntries(locales.map(l=>[l,String(form.get("message."+l)??"").trim()]));
 const config={enabled:form.get("enabled")==="on",snow:form.get("snow")==="on",santa:form.get("santa")==="on",
  fireworks:form.get("fireworks")==="on",noEndDate:form.get("noEndDate")==="on",start:String(form.get("start")??""),end:String(form.get("end")??""),greeting,message};
 if(!Number.isSafeInteger(version)||version<0||!validHoliday(config))finish("invalid");
 const {error}=await staff.client.rpc("admin_site_holiday",{p_action:"save",p_version:version,p_content:config});
 if(error)finish(error.code==="40001"?"conflict":"error");
 revalidatePath("/[locale]","layout");revalidatePath("/admin/workspace/pages/holiday");
 finish("saved");
}
