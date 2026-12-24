import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {MobileServiceExperience} from "@/components/service/mobile-service-experience";

export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale)) notFound();
 return <MobileServiceExperience locale={locale}/>;
}

export {mobileServiceMetadata as generateMetadata} from "@/lib/page-metadata";
