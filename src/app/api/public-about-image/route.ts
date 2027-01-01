import {NextResponse} from "next/server";
import {readEnabledCloudCatalog,readCloudOfferGallery} from "@/services/cloud-catalog/ui-server";
import {selectCloudOffers} from "@/services/cloud-catalog/ui-model";
import type {MachineImage} from "@/types/equipment";
import {bestPublicVisual,shouldUsePublicWatermark} from "@/services/public-visuals";

export const dynamic="force-dynamic";
export async function GET() {
 const headers={"Cache-Control":"public, max-age=0, s-maxage=300, stale-while-revalidate=60","X-Content-Type-Options":"nosniff"};
 try {
  const catalog=await readEnabledCloudCatalog("bg");
  if(!catalog||catalog==="unavailable")return NextResponse.json({image:null},{headers});
  const candidates=[
   ...selectCloudOffers(catalog,"rentals",undefined,"","","bg").slice(0,3),
   ...selectCloudOffers(catalog,"sales",undefined,"","","bg").slice(0,3)
  ];
  let fallback:MachineImage|null=null;
  for(const offer of candidates) {
   const image=await readCloudOfferGallery(offer).then(bestPublicVisual).catch(()=>null);
   if(!image||!/^\/api\/(public-catalog-media|legacy-catalog-image)\//.test(image.src))continue;
   if(image.variant==="studio"||image.variant==="branded")
    return NextResponse.json({image:{src:image.src,watermark:false}},{headers});
   fallback??=image;
  }
  return NextResponse.json({image:fallback?{src:fallback.src,watermark:shouldUsePublicWatermark(fallback)}:null},{headers});
 } catch {
  return NextResponse.json({image:null},{headers});
 }
}
