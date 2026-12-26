import "server-only";
import {createClient} from "@supabase/supabase-js";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {validHero,type HeroDocument} from "./hero-content";

export async function publishedHero():Promise<{content:HeroDocument;version:number}|null>{
 try{
  const {url,key}=getSupabasePublicConfig();
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
  const {data,error}=await client.rpc("site_hero_public");
  if(error||!data||!validHero(data.content)||!Number.isSafeInteger(data.version))return null;
  return {content:data.content,version:data.version};
 }catch{return null;}
}
