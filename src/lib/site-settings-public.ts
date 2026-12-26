import "server-only";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {validSettings} from "./site-settings";
export async function readSiteSettings(){
 try{
  const {url,key}=getSupabasePublicConfig();
  const response=await fetch(url+"/rest/v1/rpc/site_settings_public",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:"{}",cache:"no-store"});
  if(response.ok){const data:unknown=await response.json();if(validSettings(data))return data;}
 }catch{/* Existing site remains available before migration. */}
 return null;
}
