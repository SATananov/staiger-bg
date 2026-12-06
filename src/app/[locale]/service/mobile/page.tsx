import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { ServicePage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <ServicePage locale={locale} mobile/>; }

export { mobileServiceMetadata as generateMetadata } from '@/lib/page-metadata';
