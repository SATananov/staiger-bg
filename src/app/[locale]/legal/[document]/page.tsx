import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { getDictionary } from "@/lib/i18n";import { InfoPage } from "@/components/site/pages";
export function generateStaticParams(){return locales.flatMap(locale=>["privacy","terms"].map(document=>({locale,document})));}
export default async function Page({params}:{params:Promise<{locale:string;document:string}>}) { const {locale,document}=await params;if(!isLocale(locale))notFound();if(document!=="privacy"&&document!=="terms")notFound();const t=getDictionary(locale);return <InfoPage locale={locale} title={document==="privacy"?t.pages.privacyTitle:t.pages.termsTitle} description={t.pages.legalPlaceholder}/>; }

export { legalMetadata as generateMetadata } from '@/lib/page-metadata';
