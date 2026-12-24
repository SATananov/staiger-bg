import { notFound } from "next/navigation";
import { isLocale } from "@/config/locales";
import { HomePage } from "@/components/site/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <HomePage locale={locale}/>; }

export { homeMetadata as generateMetadata } from '@/lib/page-metadata';
