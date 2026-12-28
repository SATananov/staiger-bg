"use server";
import {settingsAllowed} from "@/app/admin/staff/settings-access-check";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {validCompanyIdentifiers} from "@/lib/admin/company-v33-model";
import {PREFERENCES_COOKIE,parsePreferences} from "@/lib/admin/preferences-model";

export async function savePreferences(form:FormData):Promise<void>{
  await requireStaffPage("presence:touch");
  const current=parsePreferences({density:form.get("density"),pageSize:Number(form.get("pageSize")),reminders:form.get("reminders")==="true",dateFormat:form.get("dateFormat")});
  (await cookies()).set(PREFERENCES_COOKIE,JSON.stringify(current),{path:"/admin",httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",maxAge:31536000});
  redirect("/admin/workspace/settings?tab=appearance&result=saved");
}
export async function saveCompany(form:FormData):Promise<void>{
  const staff=await requireStaffPage("staff:manage");
  if(!await settingsAllowed(staff,"company.read")||!await settingsAllowed(staff,"company.edit"))redirect("/admin/denied");
  const name=String(form.get("companyName")??"").trim(),address=String(form.get("address")??"").trim(),email=String(form.get("email")??"").trim(),phone=String(form.get("phone")??"").trim(),website=String(form.get("website")??"").trim(),version=String(form.get("version")??"");
  const eik=String(form.get("eik")??"").trim(),vatNumber=String(form.get("vatNumber")??"").trim().toUpperCase(),representative=String(form.get("representative")??"").trim();
  const finish=(code:string):never=>redirect("/admin/workspace/settings?tab=company&result="+code);
  if(!validCompanyIdentifiers(eik,vatNumber)||representative.length>160||!name||name.length>160||address.length>300||email.length>254||phone.length>60||website.length>250||!/^\d+$/.test(version)||!Number.isSafeInteger(Number(version))||Number(version)>=2147483647)return finish("invalid");
  const {error}=await staff.client.rpc("admin_v33_save_company",{p_name:name,p_address:address,p_email:email,p_phone:phone,p_website:website,p_eik:eik,p_vat_number:vatNumber,p_representative:representative,p_expected_version:Number(version)});
  if(error)finish(error.code==="40001"?"conflict":"error");
  finish("saved");
}
