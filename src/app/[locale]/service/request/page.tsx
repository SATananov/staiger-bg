import Link from "next/link";
import {notFound} from "next/navigation";
import {isLocale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";
import {requestKinds,type RequestKind} from "@/lib/service-requests/model";
import {ServiceRequestForm} from "@/components/requests/service-request-form";
import {serviceRequestCopy} from "@/components/requests/service-request-copy";

export const metadata={title:"STAIGER BG | Service request",robots:{index:false,follow:true}};
export default async function ServiceRequestPage({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<{kind?:string;mode?:string}>}){
 const {locale}=await params;
 if(!isLocale(locale))notFound();
 const query=await searchParams,c=serviceRequestCopy[locale];
 const kind=requestKinds.includes(query.kind as RequestKind)?query.kind as RequestKind:"maintenance";
 return <main id="main-content" className="page"><div className="container" style={{maxWidth:960}}>
  <Link className="text-link" href={hrefFor(locale,"/service")}>← {c.back}</Link>
  <header style={{margin:"24px 0"}}><p className="eyebrow">STAIGER BG</p><h1>{c.title}</h1><p>{c.lead}</p></header>
  <ServiceRequestForm locale={locale} initialKind={kind} initialMode={query.mode==="mobile"?"mobile":"workshop"}/>
 </div></main>;
}
