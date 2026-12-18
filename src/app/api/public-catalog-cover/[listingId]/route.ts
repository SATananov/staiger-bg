import { NextResponse } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { createAnonymousGalleryReader } from "@/services/cloud-catalog/reader";
import { projectPublicGallery } from "@/services/cloud-catalog/media-contract";
import { bestPublicVisual } from "@/services/public-visuals";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control":"private, no-store, max-age=0", "X-Content-Type-Options":"nosniff" };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function GET(_request:Request,{params}:{params:Promise<{listingId:string}>}) {
  const {listingId}=await params;
  if (!uuid.test(listingId) || process.env.STAIGER_CLOUD_PUBLIC_CATALOG !== "1")
    return NextResponse.json({image:null},{status:404,headers});
  try {
    // The existing anonymous RPC returns only published, approved media.
    const rows=await createAnonymousGalleryReader(getSupabasePublicConfig())(listingId);
    const image=bestPublicVisual(projectPublicGallery(listingId,"",rows));
    return NextResponse.json({image},{headers});
  } catch {
    return NextResponse.json({image:null},{status:503,headers});
  }
}
