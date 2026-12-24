import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { MachinePage } from "@/components/site/pages";
export function generateStaticParams(){return locales.map(locale=>({locale,machineId:"foundation"}));}
export default async function Page({params}:{params:Promise<{locale:string;machineId:string}>}) { const {locale,machineId}=await params;if(!isLocale(locale))notFound();return <MachinePage locale={locale} kind="rentals" id={machineId} specification/>; }

export { rentalSpecificationMetadata as generateMetadata } from '@/lib/page-metadata';
