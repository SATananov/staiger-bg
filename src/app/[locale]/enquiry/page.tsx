import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {listingUuid} from "@/lib/rental-requests/model";
import {SalesEnquiryForm} from "@/components/requests/sales-enquiry-form";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
const titles={bg:"Запитване за продажба",en:"Sales enquiry",el:"Αίτημα αγοράς",sr:"Upit za prodaju"};
export const dynamic="force-dynamic";
export const metadata={robots:{index:false,follow:true}};
export default async function EnquiryPage({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{listing?:string}>}){
 const {locale}=await params,{listing}=await searchParams;
 if(!isLocale(locale)||!listing||!listingUuid.test(listing))notFound();
 const {data,error}=await createSupabaseServiceClient().rpc("public_business_listing",{p_id:listing});
 if(error||!data)notFound();
 return <main className="page"><div className="container"><h1>{titles[locale]}</h1>
  <p>{String(data.code??listing)}</p><SalesEnquiryForm locale={locale} listing={listing}/></div></main>;
}
