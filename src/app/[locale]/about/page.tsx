import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { InfoPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <InfoPage locale={locale} title="За нас" description="Информацията за компанията ще бъде подготвена въз основа на проверени източници."/>; }

export { aboutMetadata as generateMetadata } from '@/lib/page-metadata';
