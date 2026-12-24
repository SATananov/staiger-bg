import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { CatalogPage } from "@/components/site/pages";
export default async function Page({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <CatalogPage locale={locale} kind="rentals" query={await searchParams}/>; }

export { rentalsMetadata as generateMetadata } from '@/lib/page-metadata';
