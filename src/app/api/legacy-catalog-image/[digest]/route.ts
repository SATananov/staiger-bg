import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { IMAGE_DIGEST, imageDigests } from "@/services/legacy-catalog/model";
import { legacyPreviewRoot, loadLegacyCatalog } from "@/services/legacy-catalog/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const missing=()=>NextResponse.json({error:"not_found"},{status:404,headers});
export async function GET(request:NextRequest,{params}:{params:Promise<{digest:string}>}){
  if(process.env.NODE_ENV!=="development"||!['localhost','127.0.0.1'].includes(request.nextUrl.hostname))return missing();
  const {digest}=await params;if(!IMAGE_DIGEST.test(digest))return missing();
  try{const root=await legacyPreviewRoot(),snapshot=await loadLegacyCatalog();if(!root||!snapshot||!imageDigests(snapshot).has(digest))return missing();
    const dir=path.join(root,"images"),file=path.join(dir,`${digest}.webp`);
    if(await realpath(dir)!==dir||await realpath(file)!==file||(await stat(file)).size>20*1024*1024)return missing();
    const bytes=await readFile(file);if(bytes.length<12||bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WEBP"||createHash("sha256").update(bytes).digest("hex")!==digest)return missing();
    return new NextResponse(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"image/webp"}});
  }catch{return missing();}
}
