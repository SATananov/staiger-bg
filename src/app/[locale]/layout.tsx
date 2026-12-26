import {HolidayPublic} from "@/components/holiday/holiday-public";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isLocale,locales } from "@/config/locales";
import { metadataFor } from "@/lib/seo";
import { VisitorPresence } from "@/components/site/visitor-presence";
import { SiteFrame } from "@/components/site/site-shell";
import "../globals.css";
export function generateStaticParams(){return locales.map(locale=>({locale}));}
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{const {locale}=await params;if(!isLocale(locale))notFound();return metadataFor(locale);}
export default async function LocaleLayout({children,params}:{children:ReactNode;params:Promise<{locale:string}>}){const {locale}=await params;if(!isLocale(locale))notFound();return <html lang={locale} data-scroll-behavior="smooth"><body><SiteFrame locale={locale}><HolidayPublic locale={locale}/>{children}</SiteFrame>{process.env.STAIGER_VISITOR_ACTIVITY === "1" && <VisitorPresence locale={locale}/>}</body></html>;}
