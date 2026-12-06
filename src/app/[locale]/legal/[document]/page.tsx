import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { InfoPage } from "@/components/pages";
export function generateStaticParams(){return locales.flatMap(locale=>["privacy","terms"].map(document=>({locale,document})));}
export default async function Page({params}:{params:Promise<{locale:string;document:string}>}) { const {locale,document}=await params;if(!isLocale(locale))notFound();if(document!=="privacy"&&document!=="terms")notFound();return <InfoPage locale={locale} title={document==="privacy"?"Поверителност":"Условия"} description="Тази правна страница е запазено място и няма да съдържа твърдения, докато не бъде прегледана от собственика."/>; }

export { legalMetadata as generateMetadata } from '@/lib/page-metadata';
