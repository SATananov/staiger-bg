import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {Container} from "@/components/shared/ui";
import {RentalSample} from "@/components/rental-documents/rental-guide";
import {rentalGuideCopy,sampleKinds,type SampleKind} from "@/components/rental-documents/rental-guide-copy";
import {RentalSamplePrint} from "@/components/rental-documents/rental-sample-print";
export default async function Page({params}:{params:Promise<{locale:string;type:string}>}){
 const {locale,type}=await params;
 if(!isLocale(locale)||!sampleKinds.includes(type as SampleKind))notFound();
 return <main id="main-content" className="page"><Container><RentalSample locale={locale} kind={type as SampleKind} printControl={<RentalSamplePrint label={rentalGuideCopy[locale].print}/>}/></Container></main>;
}

