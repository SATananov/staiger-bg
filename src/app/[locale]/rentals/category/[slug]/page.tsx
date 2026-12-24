import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { rentalCategories } from "@/data/categories";import { CategoryPage } from "@/components/site/pages";
export function generateStaticParams(){return locales.flatMap(locale=>rentalCategories.map(category=>({locale,slug:category.slug})));}
export default async function Page({params,searchParams}:{params:Promise<{locale:string;slug:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}) { const {locale,slug}=await params;if(!isLocale(locale))notFound();return <CategoryPage locale={locale} kind="rentals" query={await searchParams} slug={slug}/>; }

export { rentalCategoryMetadata as generateMetadata } from '@/lib/page-metadata';
