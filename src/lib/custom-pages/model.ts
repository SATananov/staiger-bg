import {locales,type Locale} from "@/config/locales";
import {blocksOk,type Block,type Template} from "./blocks";
export type PageText={title:string;lead:string;body:string};
export type CustomContent={texts:Record<Locale,PageText>;cover:string;template?:Template;blocks?:Block[]};
export type CustomRecord={slug:string;draft:CustomContent|null;published:CustomContent|null;version:number;publishedVersion:number|null};
export const reserved=["home","rentals","sales","service","transport","projects","about","contacts","enquiry","legal","admin","api","custom","new","mobile-service"];
export function validSlug(s:string){return /^[a-z][a-z0-9-]{1,63}$/.test(s)&&!reserved.includes(s)&&!s.includes("--")&&!s.endsWith("-");}
export function emptyContent():CustomContent{
 return {cover:"",texts:Object.fromEntries(locales.map(l=>[l,{title:"",lead:"",body:""}])) as Record<Locale,PageText>};
}
export function validContent(v:unknown,publish=false):v is CustomContent{
 if(!v||typeof v!=="object")return false;
 const c=v as CustomContent;
 if(typeof c.cover!=="string"||c.cover.length>300||!(c.cover===""||/^\/images\/[a-zA-Z0-9/_.,-]+\.(webp|png|jpg|jpeg)$/.test(c.cover)&&!c.cover.includes("..")||/^upload:[0-9a-f-]{36}$/.test(c.cover)))return false;
 return blocksOk(c)&&!!c.texts&&locales.every(l=>{
  const t=c.texts[l];
  return !!t&&typeof t.title==="string"&&t.title.length<=100&&(!publish||!!t.title.trim())&&
   typeof t.lead==="string"&&t.lead.length<=500&&typeof t.body==="string"&&t.body.length<=30000;
 });
}
