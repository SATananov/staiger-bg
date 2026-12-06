import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { CatalogPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <CatalogPage locale={locale} kind="rentals"/>; }

export { rentalsMetadata as generateMetadata } from '@/lib/page-metadata';
