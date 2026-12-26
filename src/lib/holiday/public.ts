import "server-only";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {validHoliday} from "./model";
export async function readHoliday(){
 try{
  const {url,key}=getSupabasePublicConfig();
  const r=await fetch(url+"/rest/v1/rpc/site_holiday_public",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:"{}",cache:"no-store"});
  if(!r.ok)return null;
  const data:unknown=await r.json();return validHoliday(data)?data:null;
 }catch{return null;}
}
