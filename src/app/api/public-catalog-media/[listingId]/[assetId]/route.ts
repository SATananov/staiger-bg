import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { resolvePublicCatalogMedia } from "@/services/cloud-catalog/media-contract";
export const dynamic = "force-dynamic";
const headers = {"Cache-Control":"private, no-store, max-age=0", "Referrer-Policy":"no-referrer", "X-Content-Type-Options":"nosniff"};
export async function GET(_request: Request, {params}: {params: Promise<{listingId:string;assetId:string}>}) {
  const {listingId,assetId} = await params;
  try {
    const {url} = getSupabasePublicConfig();
    const client = createSupabaseServiceClient();
    const signed = await resolvePublicCatalogMedia({listingId,assetId,origin:url,
      lookup: async (listing,asset) => {
        const {data,error} = await client.rpc("hf15_catalog_media_object",{p_listing_id:listing,p_asset_id:asset});
        if(error) throw Error("Media lookup unavailable");
        return data;
      },
      sign: async (key,ttl) => {
        const {data,error} = await client.storage.from("machine-images").createSignedUrl(key,ttl);
        if(error) throw Error("Media signing unavailable");
        return data?.signedUrl;
      },
    });
    if(signed) return NextResponse.redirect(signed,{status:307,headers});
  } catch { /* Fail closed, without exposing keys, paths, or database errors. */ }
  return NextResponse.json({error:"not_found"},{status:404,headers});
}
