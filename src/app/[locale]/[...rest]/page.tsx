import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {publishedCustom} from "@/lib/custom-pages/public";
import {PageView} from "@/lib/custom-pages/renderer";
export const dynamic="force-dynamic";
export default async function Page({params}:{params:Promise<{locale:string;rest:string[]}>}){
 const {locale,rest}=await params;
 if(!isLocale(locale)||rest.length!==1)notFound();
 const content=await publishedCustom(rest[0]);
 if(!content)notFound();
 return <main style={{padding:"24px 20px"}}><PageView content={content} locale={locale} slug={rest[0]}/></main>;
}
