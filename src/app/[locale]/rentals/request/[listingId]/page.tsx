import Link from "next/link";
import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {equipmentPath} from "@/services/equipment-selection";
import {CatalogUnavailable} from "@/components/catalog/catalog-results-state";
import {hrefFor} from "@/lib/routes";
import {listingUuid} from "@/lib/rental-requests/model";
import {readEnabledCloudCatalog} from "@/services/cloud-catalog/ui-server";
import {findCloudOffer} from "@/services/cloud-catalog/ui-model";
import {RentalRequestForm} from "@/components/requests/rental-request-form";
import {rentalCopy} from "@/components/requests/rental-request-copy";
export const dynamic="force-dynamic";
export const metadata={title:"STAIGER BG | Rental enquiry",robots:{index:false,follow:true}};
export default async function RentalRequestPage({params}:{params:Promise<{locale:string;listingId:string}>}){
 const {locale,listingId}=await params;
 if(!isLocale(locale)||!listingUuid.test(listingId))notFound();
 const catalog=await readEnabledCloudCatalog(locale);
 if(catalog==="unavailable")return <CatalogUnavailable locale={locale} standalone/>;
 if(!catalog)notFound();
 const offer=findCloudOffer(catalog,"rentals",listingId);
 if(!offer||offer.machine.id!==listingId)notFound();
 const c=rentalCopy[locale];
 return <main id="main-content" className="page"><div className="container" style={{maxWidth:880}}>
  <Link className="text-link" href={hrefFor(locale,equipmentPath(offer.machine))}>← {c.back}</Link>
  <header style={{margin:"24px 0"}}><p className="eyebrow">STAIGER BG</p><h1>{c.title}</h1><p>{c.lead}</p></header>
  <section style={{padding:"16px 20px",marginBottom:16,borderRadius:12,background:"#dce7ef",color:"#12344c"}}>
   <small>{c.machine}</small><div><strong>{offer.machine.title||offer.machine.model||offer.code}</strong> · {offer.code}</div>
  </section>
  <RentalRequestForm locale={locale} listingId={listingId}/>
 </div></main>;
}
