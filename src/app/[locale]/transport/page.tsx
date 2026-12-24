import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {publishedPage} from "@/lib/site-content/public";
import {defaultPages} from "@/lib/site-content/defaults";
import {TransportExperience} from "@/components/transport/transport-experience";

export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const content=await publishedPage("transport",locale);
 return <TransportExperience locale={locale} content={content??defaultPages.transport[locale]}/>;
}

export {transportMetadata as generateMetadata} from "@/lib/page-metadata";
