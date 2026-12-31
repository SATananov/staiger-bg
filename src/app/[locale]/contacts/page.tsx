import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {ContactsExperience} from "@/components/company/contacts-experience";
import {readSiteSettings} from "@/lib/site-settings-public";
import {defaultSiteSettings} from "@/lib/site-settings";

export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const settings=await readSiteSettings()??defaultSiteSettings;
 return <ContactsExperience locale={locale} contacts={settings.contacts}/>;
}
export {contactsMetadata as generateMetadata} from "@/lib/page-metadata";
