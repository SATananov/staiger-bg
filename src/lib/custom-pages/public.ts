import "server-only";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {validSlug,validContent} from "./model";
import {publishedResult,PublishedPageUnavailable} from "./published-result";
export async function publishedCustom(slug:string){
 if(!validSlug(slug))return null;
 try{
  const {url,key}=getSupabasePublicConfig();
  const r=await fetch(url+"/rest/v1/rpc/custom_page_public",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({p_slug:slug}),cache:"no-store"});
  return await publishedResult(r,(data):data is import("./model").CustomContent=>validContent(data,true));
 }catch{throw new PublishedPageUnavailable();}
}
