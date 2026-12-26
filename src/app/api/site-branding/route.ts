import {NextResponse} from "next/server";
import {publishedBranding} from "@/lib/site-branding/public-api";
export const dynamic="force-dynamic";
export async function GET(){
 const record=await publishedBranding();
 return NextResponse.json(record?{settings:record.settings,version:record.version}:null,{headers:{"Cache-Control":"no-store"}});
}
