import {NextResponse,type NextRequest} from "next/server";
import {publishedBranding} from "@/lib/site-branding/public-api";
import {requireRequestAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 let key:string|null=null;
 if(request.nextUrl.searchParams.get("draft")==="1"){
  const access=await requireRequestAccess("content:draft");
  if(!access.ok)return new NextResponse(null,{status:access.status,headers});
  const {data,error}=await access.context.client.rpc("site_branding_admin",{p_action:"read"});
  if(!error)key=data?.draft?.logoKey??null;
 }else key=(await publishedBranding())?.logoKey??null;
 if(key&&/^branding\/[0-9a-f-]{36}\.webp$/.test(key)){
  try{
   const {data,error}=await createSupabaseServiceClient().storage.from("site-showcase").download(key);
   if(!error&&data)return new NextResponse(await data.arrayBuffer(),{headers:{...headers,"Content-Type":"image/webp"}});
  }catch{/* Fall back to the installed logo. */}
 }
 if(request.nextUrl.searchParams.get("draft")==="1")return new NextResponse(null,{status:404,headers});
 return NextResponse.redirect(new URL("/images/brand/logo-master-white.svg",request.url),{headers});
}
