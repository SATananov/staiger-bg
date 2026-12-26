import "server-only";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {validNavigation} from "./navigation-model";
export async function readNavigation(){
 try{
  const {url,key}=getSupabasePublicConfig();
  const r=await fetch(url+"/rest/v1/rpc/site_navigation_public",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:"{}",cache:"no-store"});
  if(r.ok){const data:unknown=await r.json();if(validNavigation(data))return data;}
 }catch{/* Keep the existing navigation until a valid version is published. */}
 return null;
}
