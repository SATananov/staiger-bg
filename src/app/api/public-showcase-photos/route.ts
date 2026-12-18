import {NextResponse,type NextRequest} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {isShowcaseSlot,showcaseKeyPattern,slotsFor,isShowcasePage} from "@/lib/site-content/showcase";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export async function GET(request:NextRequest) {
 const slot=request.nextUrl.searchParams.get("slot");
 const page=request.nextUrl.searchParams.get("page")??"";
 if(!isShowcasePage(page))return new NextResponse(null,{status:404,headers});
 if(slot!==null&&(!isShowcaseSlot(slot)||!slot.startsWith(page+"-")))return new NextResponse(null,{status:404,headers});
 try {
  const {url,key}=getSupabasePublicConfig();
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
  const read=async(s:string)=>{
   const {data,error}=await client.rpc("published_showcase_photo",{p_slot:s});
   return !error&&typeof data==="string"&&showcaseKeyPattern.test(data)?data:null;
  };
  if(!slot) {
   const slots=slotsFor(page);
   const keys=await Promise.all(slots.map(read));
   return NextResponse.json(Object.fromEntries(slots.map((s,i)=>[s,Boolean(keys[i])])),{headers});
  }
  const objectKey=await read(slot);
  if(!objectKey)return new NextResponse(null,{status:404,headers});
  const {data,error}=await createSupabaseServiceClient().storage.from("site-showcase").download(objectKey);
  if(error||!data)return new NextResponse(null,{status:404,headers});
  return new NextResponse(await data.arrayBuffer(),{headers:{...headers,"Content-Type":"image/webp"}});
 } catch {
  return slot?new NextResponse(null,{status:404,headers}):NextResponse.json({},{headers});
 }
}
