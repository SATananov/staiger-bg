import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { getDictionary } from "@/lib/i18n";import { InfoPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();const t=getDictionary(locale);return <InfoPage locale={locale} title={t.nav.projects} description={t.pages.projects} image="projects"/>; }

export { projectsMetadata as generateMetadata } from '@/lib/page-metadata';
