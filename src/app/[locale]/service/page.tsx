import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { ServicePage } from "@/components/site/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <ServicePage locale={locale}/>; }

export { serviceMetadata as generateMetadata } from '@/lib/page-metadata';
