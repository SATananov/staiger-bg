import { notFound } from "next/navigation";import { isLocale,locales } from "@/config/locales";import { MachinePage } from "@/components/site/pages";
// `foundation` proves the route shape without inventing a machine record or linking to it.
export function generateStaticParams(){return locales.map(locale=>({locale,machineId:"foundation"}));}
export default async function Page({params}:{params:Promise<{locale:string;machineId:string}>}) { const {locale,machineId}=await params;if(!isLocale(locale))notFound();return <MachinePage locale={locale} kind="sales" id={machineId}/>; }

export { salesMachineMetadata as generateMetadata } from '@/lib/page-metadata';
