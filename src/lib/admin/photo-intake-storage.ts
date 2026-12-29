import "server-only";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import type {StaffContext} from "@/lib/admin/access";

export const PHOTO_BUCKET="staff-photo-intake-v2";
export const photoUuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const photoStorage=()=>createSupabaseServiceClient().storage;
export const photoStore=()=>photoStorage().from(PHOTO_BUCKET);
export async function photoOffice(staff:StaffContext) {
 if(staff.aal!=="aal2"||!staff.roles.some(r=>r==="owner"||r==="admin"))return false;
 const checks=await Promise.all(["machines.read","machines.media"].map(p_key=>staff.client.rpc("staff_v12_machine_check",{p_key})));
 return checks.every(r=>!r.error&&r.data===true);
}
export async function photoRead<T>(key:string):Promise<T|null> {
 const {data,error}=await photoStore().download(key);
 if(error||!data)return null;
 try{return JSON.parse(await data.text()) as T;}catch{return null;}
}
export async function photoWrite(key:string,value:unknown,upsert=false) {
 const {error}=await photoStore().upload(key,JSON.stringify(value),{contentType:"application/json",upsert});
 return !error;
}
export async function photoGranted(id:string) {
 if(!photoUuid.test(id))return false;
 const grant=await photoRead<{enabled:boolean}>("grants/"+id+".json");
 return grant?.enabled===true;
}
export async function photoReady() {
 const {data,error}=await photoStorage().getBucket(PHOTO_BUCKET);
 return !error&&!!data&&!data.public;
}
export type PhotoBatch={id:string;actor:string;reference:string;note:string;created:string;count?:number;source?:string};
export type PhotoReview={status:"approved"|"returned";note:string;machineId?:string};
export async function photoList(prefix:string) {
 const result:string[]=[];
 for(let offset=0;;offset+=100){
  const {data,error}=await photoStore().list(prefix,{limit:100,offset,sortBy:{column:"name",order:"asc"}});
  if(error)throw new Error("storage_unavailable");
  result.push(...(data??[]).map(x=>x.name));
  if(!data||data.length<100)break;
  if(offset>=10000)throw new Error("list_limit");
 }
 return result;
}
