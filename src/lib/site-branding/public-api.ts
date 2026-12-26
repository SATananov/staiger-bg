import "server-only";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {validBranding} from "./branding";
export async function publishedBranding(){
 try{
  const {url,key}=getSupabasePublicConfig();
  const r=await fetch(url+"/rest/v1/rpc/site_branding_public",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:"{}",cache:"no-store"});
  if(!r.ok)return null;
  const data=await r.json();
  if(!validBranding(data?.content?.settings)||typeof data?.content?.logoKey!=="string"||
   !/^branding\/[0-9a-f-]{36}\.webp$/.test(data.content.logoKey))return null;
  return {settings:data.content.settings,logoKey:data.content.logoKey as string,version:data.version as number};
 }catch{return null;}
}
