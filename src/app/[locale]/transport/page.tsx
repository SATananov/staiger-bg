import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { getDictionary } from "@/lib/i18n";import { InfoPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <InfoPage locale={locale} title={getDictionary(locale).nav.transport} description="Информация за специализирания транспорт ще бъде добавена от проверени източници."/>; }

export { transportMetadata as generateMetadata } from '@/lib/page-metadata';
