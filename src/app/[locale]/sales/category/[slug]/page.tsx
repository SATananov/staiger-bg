import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { salesCategories } from "@/data/categories";import { CategoryPage } from "@/components/site/pages";
export function generateStaticParams(){return locales.flatMap(locale=>salesCategories.map(category=>({locale,slug:category.slug})));}
export default async function Page({params,searchParams}:{params:Promise<{locale:string;slug:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}) { const {locale,slug}=await params;if(!isLocale(locale))notFound();return <CategoryPage locale={locale} kind="sales" query={await searchParams} slug={slug}/>; }

export { salesCategoryMetadata as generateMetadata } from '@/lib/page-metadata';
