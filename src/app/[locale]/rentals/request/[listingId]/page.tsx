import Link from "next/link";
import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";
import {listingUuid} from "@/lib/rental-requests/model";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {cloudLocales} from "@/services/cloud-catalog/model";
import {RentalRequestForm} from "@/components/rental-request-form";
import {rentalCopy} from "@/components/rental-request-copy";
export const dynamic="force-dynamic";
export const metadata={title:"STAIGER BG | Rental enquiry",robots:{index:false,follow:true}};
export default async function RentalRequestPage({params}:{params:Promise<{locale:string;listingId:string}>}){
 const {locale,listingId}=await params;
 if(!isLocale(locale)||!listingUuid.test(listingId))notFound();
 const db=createSupabaseServiceClient();
 const listing=await db.from("listings").select("id,machine_id,listing_code").eq("id",listingId)
  .eq("kind","rental").eq("review_status","approved").eq("publication_status","published").is("deleted_at",null).maybeSingle();
 if(listing.error)throw new Error("Rental listing unavailable");
 if(!listing.data)notFound();
 const machine=await db.from("machines").select("model").eq("id",listing.data.machine_id)
  .eq("review_status","approved").eq("publication_status","published").is("deleted_at",null).maybeSingle();
 if(machine.error)throw new Error("Machine unavailable");
 if(!machine.data)notFound();
 const translation=await db.from("listing_translations").select("title").eq("listing_id",listingId)
  .eq("locale",cloudLocales[locale]).eq("review_status","approved").eq("publication_status","published").maybeSingle();
 const c=rentalCopy[locale];
 return <main id="main-content" className="page"><div className="container" style={{maxWidth:880}}>
  <Link className="text-link" href={hrefFor(locale,"/rentals/"+listingId)}>← {c.back}</Link>
  <header style={{margin:"24px 0"}}><p className="eyebrow">STAIGER BG</p><h1>{c.title}</h1><p>{c.lead}</p></header>
  <section style={{padding:"16px 20px",marginBottom:16,borderRadius:12,background:"#dce7ef",color:"#12344c"}}>
   <small>{c.machine}</small><div><strong>{translation.data?.title||machine.data.model||listing.data.listing_code}</strong> · {listing.data.listing_code}</div>
  </section>
  <RentalRequestForm locale={locale} listingId={listingId}/>
 </div></main>;
}
