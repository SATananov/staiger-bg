import { notFound } from "next/navigation";
import { isLocale } from "@/config/locales";
import { metadataForPage } from "@/lib/seo";
import { readEnabledCloudCatalog } from "@/services/cloud-catalog/ui-server";
import { cloudCategories, findCloudOffer } from "@/services/cloud-catalog/ui-model";
import { readLegacyCatalog, legacyCategories } from "@/services/legacy-catalog/server";
import { localizeLegacyTitle } from "@/services/legacy-catalog/localization";
import { getCategory } from "@/services/catalog";

type LocaleParams={params:Promise<{locale:string}>};
type SlugParams={params:Promise<{locale:string;slug:string}>};
type MachineParams={params:Promise<{locale:string;machineId:string}>};
type LegalParams={params:Promise<{locale:string;document:string}>};
const localeOrNotFound=(locale:string)=>{if(!isLocale(locale))notFound();return locale;};

export async function homeMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"home","");}
export async function salesMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"sales","/sales");}
export async function rentalsMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"rentals","/rentals");}
export async function salesCategoryMetadata({params}:SlugParams){const {locale,slug}=await params;const language=localeOrNotFound(locale),cloud=await readEnabledCloudCatalog(language);if(cloud==="unavailable")return {robots:{index:false}};const snapshot=cloud?null:await readLegacyCatalog(),category=cloud?cloudCategories(cloud,"sales").find(c=>c.slug===slug):snapshot?legacyCategories(snapshot,"sales",language).find(c=>c.slug===slug):getCategory("sales",slug,language);if(!category)notFound();return metadataForPage(language,"category",`/sales/category/${slug}`,category.name);}
export async function rentalCategoryMetadata({params}:SlugParams){const {locale,slug}=await params;const language=localeOrNotFound(locale),cloud=await readEnabledCloudCatalog(language);if(cloud==="unavailable")return {robots:{index:false}};const snapshot=cloud?null:await readLegacyCatalog(),category=cloud?cloudCategories(cloud,"rentals").find(c=>c.slug===slug):snapshot?legacyCategories(snapshot,"rentals",language).find(c=>c.slug===slug):getCategory("rentals",slug,language);if(!category)notFound();return metadataForPage(language,"category",`/rentals/category/${slug}`,category.name);}
export async function salesMachineMetadata({params}:MachineParams){const {locale,machineId}=await params;const language=localeOrNotFound(locale),cloud=await readEnabledCloudCatalog(language);if(cloud==="unavailable")return {robots:{index:false}};const snapshot=cloud?null:await readLegacyCatalog(),offer=snapshot?.offers.find(o=>o.kind==="sales"&&o.id===machineId);if(cloud&&!findCloudOffer(cloud,"sales",machineId))notFound();return metadataForPage(language,"machine",`/sales/${machineId}`,cloud?findCloudOffer(cloud,"sales",machineId)?.machine.title:offer?localizeLegacyTitle(offer.title,language):undefined);}
export async function rentalSpecificationMetadata({params}:MachineParams){const {locale,machineId}=await params;const language=localeOrNotFound(locale),cloud=await readEnabledCloudCatalog(language);if(cloud==="unavailable")return {robots:{index:false}};const snapshot=cloud?null:await readLegacyCatalog(),offer=snapshot?.offers.find(o=>o.kind==="rentals"&&o.id===machineId);if(cloud&&!findCloudOffer(cloud,"rentals",machineId))notFound();return metadataForPage(language,"specifications",`/rentals/specifications/${machineId}`,cloud?findCloudOffer(cloud,"rentals",machineId)?.machine.title:offer?localizeLegacyTitle(offer.title,language):undefined);}
export async function serviceMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"service","/service");}
export async function mobileServiceMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"mobileService","/service/mobile");}
export async function transportMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"transport","/transport");}
export async function projectsMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"projects","/projects");}
export async function aboutMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"about","/about");}
export async function contactsMetadata({params}:LocaleParams){const {locale}=await params;return metadataForPage(localeOrNotFound(locale),"contacts","/contacts");}
export async function legalMetadata({params}:LegalParams){const {locale,document}=await params;const language=localeOrNotFound(locale);if(document!=="privacy"&&document!=="terms")notFound();const key=document;return metadataForPage(language,key,`/legal/${document}`);}
