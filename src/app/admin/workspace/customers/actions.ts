"use server";

import {customerNamesFromForm} from "@/lib/admin/customer-names";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { CUSTOMER_PATH, CUSTOMER_PERMISSION, CUSTOMER_UUID, customerError, customerVersion } from "@/lib/admin/customer-model";
import { internationalFromForm,parseDuplicates,type InternationalSaveState } from "@/lib/admin/customer-international";

export async function saveCustomer(_state:InternationalSaveState,form:FormData):Promise<InternationalSaveState>{
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const input=internationalFromForm(form);
  const names=customerNamesFromForm(form);
  const rawId=form.get("id"),rawVersion=form.get("version");
  const create=rawId===""&&rawVersion==="";
  const id=typeof rawId==="string"&&CUSTOMER_UUID.test(rawId)?rawId:null;
  const version=customerVersion(rawVersion);
  if(!input||!names||(!create&&(!id||version===null)))return {message:"Проверете основните данни, контактите и търговските предпочитания."};
  const {data:matches,error:duplicateError}=await staff.client.rpc("admin_v40_customer_duplicates",{p_id:create?null:id,p_name:input.data.name,p_email:input.data.email,p_phone:input.data.phone});
  const duplicates=duplicateError?null:parseDuplicates(matches);
  if(!duplicates)return {message:"Проверката за дублирани клиенти временно не е достъпна. Опитайте отново."};
  if(duplicates.length){
    // This token binds the advisory confirmation to the exact submitted values
    // and current candidate set. It is not an authorization credential.
    const confirmation=createHash("sha256").update(JSON.stringify([id,version,input,names,duplicates.map(row=>row.id)])).digest("hex");
    if(form.get("duplicateConfirmation")!==confirmation)return {message:"Открити са сходни клиентски записи. Проверете ги, преди да запазите.",duplicates,confirmation};
  }
  const {data,error}=await staff.client.rpc("admin_v40_customer_save_names",{p_names:names,p_id:create?null:id,p_version:create?null:version,p_data:input.data,p_assignee:input.data.assignee,p_preferences:input.preferences});
  if(error)return {message:error.code==="22023"?"Проверете въведените данни, формата на данъчния номер за избраната държава и отговорния служител.":customerError(error.code)};
  if(typeof data!=="string"||!CUSTOMER_UUID.test(data)||(!create&&data!==id))return {message:"Не получихме потвърждение за записа. Проверете списъка с клиенти, преди да опитате отново."};
  const rentalRequest=form.get("rentalRequest");
  if(create&&typeof rentalRequest==="string"&&CUSTOMER_UUID.test(rentalRequest)){
    redirect("/admin/workspace/rental-requests?id="+rentalRequest+"&customerId="+data);
  }
  const serviceRequest=form.get("serviceRequest");
  if(create&&typeof serviceRequest==="string"&&CUSTOMER_UUID.test(serviceRequest)){
    redirect("/admin/workspace/services/requests?id="+serviceRequest+"&customerId="+data);
  }
  if(create&&form.get("quoteFlow")==="1"){
    const listing=form.get("quoteListing");
    const suffix=typeof listing==="string"&&CUSTOMER_UUID.test(listing)?"&listing="+listing:"";
    redirect("/admin/workspace/client-quotes/new?customerId="+data+suffix);
  }
  redirect(CUSTOMER_PATH+"/"+data+"?result="+(create?"created":"saved"));
}
export async function archiveCustomer(form:FormData):Promise<void>{
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const id=form.get("id"),version=customerVersion(form.get("version")),archived=form.get("archived");
  if(typeof id!=="string"||!CUSTOMER_UUID.test(id))redirect(CUSTOMER_PATH);
  const base=CUSTOMER_PATH+"/"+id;
  if(version===null||(archived!=="true"&&archived!=="false"))redirect(base+"?result=invalid");
  const {error}=await staff.client.rpc("admin_v40_customer_archive",{p_id:id,p_version:version,p_archived:archived==="true"});
  redirect(base+"?result="+(error?(error.code==="40001"?"conflict":"error"):archived==="true"?"archived":"restored"));
}

export async function deleteCustomer(form:FormData):Promise<void>{
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const id=form.get("id"),version=customerVersion(form.get("version")),number=form.get("number");
  if(!staff.roles.includes("owner")||typeof id!=="string"||!CUSTOMER_UUID.test(id)||version===null||typeof number!=="string"||!/^\d+$/.test(number))redirect(CUSTOMER_PATH);
  const {error}=await staff.client.rpc("admin_v40_customer_delete",{p_id:id,p_version:version,p_number:number});
  if(error)redirect(CUSTOMER_PATH+"/"+id+"?result=delete_error");
  redirect(CUSTOMER_PATH+"?result=deleted");
}
