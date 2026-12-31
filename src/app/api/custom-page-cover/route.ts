import {NextResponse,type NextRequest} from "next/server";
import {publishedCustom} from "@/lib/custom-pages/public";
import {getStaffAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const id=req.nextUrl.searchParams.get("id")??"";
 const slug=req.nextUrl.searchParams.get("slug");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))return new NextResponse(null,{status:404});
 if(slug){
  let c:Awaited<ReturnType<typeof publishedCustom>>;
  try{c=await publishedCustom(slug);}catch{return new NextResponse(null,{status:503,headers:{"Cache-Control":"no-store"}});}
  const ref="upload:"+id;
  if(!c||!(c.cover===ref||c.blocks?.some(b=>b.visible&&b.images.includes(ref))))return new NextResponse(null,{status:404});
 }else{
  const a=await getStaffAccess("content:draft");
  if(!a.ok||a.context.aal!=="aal2")return new NextResponse(null,{status:403});
  const {data,error}=await a.context.client.rpc("staff_v20_pages_check",{p_key:"pages.read"});
  if(error||data!==true)return new NextResponse(null,{status:403});
 }
 const {data,error}=await createSupabaseServiceClient().storage.from("site-image-library").download("custom-pages/"+id+".webp");
 if(error||!data)return new NextResponse(null,{status:404});
 return new NextResponse(await data.arrayBuffer(),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
