import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { getDictionary } from "@/lib/i18n";import { InfoPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <InfoPage locale={locale} title={getDictionary(locale).nav.projects} description="Проектна информация ще бъде добавена след потвърждение на материалите."/>; }

export { projectsMetadata as generateMetadata } from '@/lib/page-metadata';
