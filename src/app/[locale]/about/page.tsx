import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { AboutPage } from "@/components/site/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <AboutPage locale={locale}/>; }

export { aboutMetadata as generateMetadata } from '@/lib/page-metadata';
