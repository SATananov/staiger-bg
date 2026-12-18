import "server-only";
import {connection} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {parsePageText,type PageSlug,type PageLocale} from "./model";

export async function publishedPage(slug:PageSlug,locale:PageLocale) {
 // Read after the request begins, so publication changes reach public pages.
 await connection();
 try {
  const {url,key}=getSupabasePublicConfig();
  const client=createClient(url,key,{
   auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}
  });
  const {data,error}=await client.rpc("published_site_page",{p_slug:slug,p_locale:locale});
  return error?null:parsePageText(data);
 } catch { return null; }
}
