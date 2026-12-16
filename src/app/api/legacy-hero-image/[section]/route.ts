import { NextResponse, type NextRequest } from "next/server";
import { isReferenceSection, readHeroReference } from "@/services/legacy-catalog/hero-reference-server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const missing=()=>NextResponse.json({error:"not_found"},{status:404,headers});
export async function GET(request:NextRequest,{params}:{params:Promise<{section:string}>}) {
  const host=request.headers.get("host")??"",forwarded=request.headers.get("x-forwarded-host");
  const local=/^(localhost|127\.0\.0\.1)(:\d+)?$/i;
  if(process.env.NODE_ENV!=="development"||!local.test(host)||(forwarded&&!local.test(forwarded))||!['localhost','127.0.0.1'].includes(request.nextUrl.hostname))return missing();
  const {section}=await params;if(!isReferenceSection(section))return missing();
  const result=await readHeroReference(section);if(!result)return missing();
  return new NextResponse(new Uint8Array(result.bytes),{headers:{...headers,"Content-Type":result.reference.mime}});
}
