import { NextResponse } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { createAnonymousCoverBatchReader } from "@/services/cloud-catalog/cover-batch-reader";
import { projectPublicGallery } from "@/services/cloud-catalog/media-contract";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff"};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export async function POST(request:Request) {
  if(process.env.STAIGER_CLOUD_PUBLIC_CATALOG!=="1") return NextResponse.json({error:"unavailable"},{status:404,headers});
  let ids:string[];
  try {
    const body=await request.text();
    if(body.length>4096) throw Error();
    const input=JSON.parse(body) as {ids?:unknown};
    if(!Array.isArray(input.ids)||!input.ids.length||input.ids.length>48||input.ids.some(id=>typeof id!=="string"||!uuid.test(id))) throw Error();
    ids=[...new Set(input.ids as string[])];
  } catch {return NextResponse.json({error:"invalid"},{status:400,headers});}
  try {
    const rows=await createAnonymousCoverBatchReader(getSupabasePublicConfig())(ids);
    const covers=Object.fromEntries(ids.map(id=>[id,null])) as Record<string,ReturnType<typeof projectPublicGallery>[number]|null>;
    if(!Array.isArray(rows)||rows.length>ids.length) throw Error();
    for(const row of rows) {
      if(!row || typeof row.listing_id!=="string" || !Object.hasOwn(covers,row.listing_id) || covers[row.listing_id]) throw Error();
      const [image]=projectPublicGallery(row.listing_id,"",[row]);
      covers[row.listing_id]=image;
    }
    return NextResponse.json({covers},{headers});
  } catch {return NextResponse.json({error:"unavailable"},{status:503,headers});}
}
