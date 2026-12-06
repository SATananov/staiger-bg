import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { salesCategories } from "@/data/categories";import { CategoryPage } from "@/components/pages";
export function generateStaticParams(){return locales.flatMap(locale=>salesCategories.map(category=>({locale,slug:category.slug})));}
export default async function Page({params}:{params:Promise<{locale:string;slug:string}>}) { const {locale,slug}=await params;if(!isLocale(locale))notFound();return <CategoryPage locale={locale} kind="sales" slug={slug}/>; }

export { salesCategoryMetadata as generateMetadata } from '@/lib/page-metadata';
