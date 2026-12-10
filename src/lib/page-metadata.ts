import { notFound } from "next/navigation";
import { isLocale } from "@/config/locales";
import { metadataForPage } from "@/lib/seo";
import { getCategory } from "@/services/catalog";

type LocaleParams={params:Promise<{locale:string}>};
type SlugParams={params:Promise<{locale:string;slug:string}>};
type MachineParams={params:Promise<{locale:string;machineId:string}>};
type LegalParams={params:Promise<{locale:string;document:string}>};
const localeOrNotFound=(locale:string)=>{if(!isLocale(locale))notFound();return locale;};

export async function homeMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"home","");}
export async function salesMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"sales","/sales");}
export async function rentalsMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"rentals","/rentals");}
export async function salesCategoryMetadata({params}:SlugParams){const {locale,slug}=await params;const language=localeOrNotFound(locale),category=getCategory("sales",slug,language);if(!category)notFound();return metadataForPage(language,"category",`/sales/category/${slug}`,category.name);}
export async function rentalCategoryMetadata({params}:SlugParams){const {locale,slug}=await params;const language=localeOrNotFound(locale),category=getCategory("rentals",slug,language);if(!category)notFound();return metadataForPage(language,"category",`/rentals/category/${slug}`,category.name);}
export async function salesMachineMetadata({params}:MachineParams){const {locale,machineId}=await params;return metadataForPage(localeOrNotFound(locale),"machine",`/sales/${machineId}`);}
export async function rentalSpecificationMetadata({params}:MachineParams){const {locale,machineId}=await params;return metadataForPage(localeOrNotFound(locale),"specifications",`/rentals/specifications/${machineId}`);}
export async function serviceMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"service","/service");}
export async function mobileServiceMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"mobileService","/service/mobile");}
export async function transportMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"transport","/transport");}
export async function projectsMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"projects","/projects");}
export async function aboutMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"about","/about");}
export async function contactsMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"contacts","/contacts");}
export async function legalMetadata({params}:LegalParams){const {locale,document}=await params;const language=localeOrNotFound(locale);if(document!=="privacy"&&document!=="terms")notFound();const key=document;return metadataForPage(language,key,`/legal/${document}`);}
