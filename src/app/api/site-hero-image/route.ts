import {NextResponse,type NextRequest} from "next/server";
import {publishedHero} from "@/lib/site-content/hero-public";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {HERO_SECTIONS,type HeroSection} from "@/services/legacy-catalog/hero-model";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const slide=request.nextUrl.searchParams.get("slide");
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 if(!HERO_SECTIONS.includes(slide as HeroSection))return new NextResponse(null,{status:404,headers});
 const record=await publishedHero(),key=record?.content.slides[slide as HeroSection]?.imageKey;
 if(!key)return new NextResponse(null,{status:404,headers});
 try{
  const {data,error}=await createSupabaseServiceClient().storage.from("site-hero").download(key);
  if(error||!data)return new NextResponse(null,{status:404,headers});
  return new NextResponse(await data.arrayBuffer(),{headers:{...headers,"Content-Type":"image/webp"}});
 }catch{return new NextResponse(null,{status:503,headers});}
}
