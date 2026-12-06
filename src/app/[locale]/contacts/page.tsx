import { notFound } from "next/navigation";import { isLocale } from "@/config/locales";import { ContactsPage } from "@/components/pages";
export default async function Page({params}:{params:Promise<{locale:string}>}) { const {locale}=await params;if(!isLocale(locale))notFound();return <ContactsPage locale={locale}/>; }

export { contactsMetadata as generateMetadata } from '@/lib/page-metadata';
