"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {SERVICE_PATH,UUID,detailKeys} from "./model";

export async function serviceAction(form:FormData):Promise<void>{
 const staff=await requireStaffPage("customers:manage");
 const action=String(form.get("action")??""),id=String(form.get("id")??""),version=Number(form.get("version"));
 if(!["create","save","plan","start","complete","cancel"].includes(action))redirect(SERVICE_PATH+"?error=invalid");
 if(action!=="create"&&(!UUID.test(id)||!Number.isSafeInteger(version)||version<1))redirect(SERVICE_PATH+"?error=invalid");
 const path=action==="create"?SERVICE_PATH+"/new":SERVICE_PATH+"/"+id;
 let data:Record<string,unknown>={};
 if(action==="create"){
  for(const key of ["mode","ownership","customer_id","listing_id","machine_name","machine_code","symptoms","location"])data[key]=String(form.get(key)??"").trim();
 }else if(action==="save"){
  data=Object.fromEntries(detailKeys.map(k=>[k,String(form.get(k)??"").trim()]));
  try{data.technicians=JSON.parse(String(form.get("technicians")??"[]"));}catch{redirect(path+"?error=invalid");}
 }
 if(action==="create"||action==="save"){
  try{data.checklist=JSON.parse(String(form.get("checklist")??"[]"));}catch{redirect(path+"?error=invalid");}
 }
 if(action==="create"&&!data.symptoms&&Array.isArray(data.checklist)&&data.checklist.length) data.symptoms="Планирани сервизни дейности";
 if(action==="complete"&&form.get("ready")==="true")data.ready=true;
 const result=await staff.client.rpc("admin_service_workspace",{p_action:action,p_id:action==="create"?null:id,p_version:action==="create"?null:version,p_data:data});
 if(result.error||!result.data||typeof result.data!=="object"||!("id" in result.data))redirect(path+"?error="+(result.error?.code==="40001"?"conflict":result.error?.code==="23514"?"locked":"invalid"));
 const saved=result.data as {id:string};
 revalidatePath(SERVICE_PATH);
 revalidatePath(SERVICE_PATH+"/"+saved.id);
 redirect(SERVICE_PATH+"/"+saved.id+"?saved="+action);
}
