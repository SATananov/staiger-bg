import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {ContactsExperience} from "@/components/company/contacts-experience";

export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 return <ContactsExperience locale={locale}/>;
}
export {contactsMetadata as generateMetadata} from "@/lib/page-metadata";
