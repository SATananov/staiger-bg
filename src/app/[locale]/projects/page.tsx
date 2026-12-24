import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {publishedPage} from "@/lib/site-content/public";
import {defaultPages} from "@/lib/site-content/defaults";
import {ProjectsExperience} from "@/components/projects/projects-experience";

export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const content=await publishedPage("projects",locale);
 return <ProjectsExperience locale={locale} content={content??defaultPages.projects[locale]}/>;
}

export {projectsMetadata as generateMetadata} from "@/lib/page-metadata";
