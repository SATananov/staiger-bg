import {validInternalPath,localizeInternalPath} from "./internal-path";
import type {Locale} from "@/config/locales";
import {getDictionary} from "@/lib/i18n";
import {hrefFor,navigation} from "@/lib/routes";
export const targets=["home","rentals","sales","service","transport","projects","about","contacts","mobileService","internal","custom"] as const;
export type Target=typeof targets[number];
export type NavEntry={id:string;target:Target;url:string;labels:Record<Locale,string>};
export type NavigationContent={header:NavEntry[];footer:NavEntry[];quick:NavEntry[]};
export type NavRecord={draft:NavigationContent|null;published:NavigationContent|null;version:number;publishedVersion:number|null};
export const targetPaths:Record<Exclude<Target,"custom"|"internal">,string>={home:"",rentals:"/rentals",sales:"/sales",service:"/service",transport:"/transport",projects:"/projects",about:"/about",contacts:"/contacts",mobileService:"/service/mobile"};
export function targetLabel(target:Target,locale:Locale){
 const t=getDictionary(locale);
 return target==="custom"||target==="internal"?"":target==="mobileService"?t.pages.mobileService:t.nav[target];
}
export function newEntry(target:Target,id:string):NavEntry{
 return {id,target,url:"",labels:{bg:targetLabel(target,"bg"),en:targetLabel(target,"en"),el:targetLabel(target,"el"),sr:targetLabel(target,"sr")}};
}
export function defaultNavigation():NavigationContent{
 return {header:navigation.map(x=>newEntry(x.key,x.key)),
 footer:(["home","about","contacts","mobileService"] as const).map(x=>newEntry(x,x)),
 quick:(["home","rentals","sales","contacts"] as const).map(x=>newEntry(x,x))};
}
export function validUrl(url:string){
 return url.length<=500&&(/^(https:\/\/[^\s/@]+(?:\/[^\s]*)?|mailto:[^\s@]+@[^\s@]+\.[^\s@]+|tel:\+?[0-9 ()-]{5,40})$/i.test(url));
}
export function validNavigation(v:unknown):v is NavigationContent{
 if(!v||typeof v!=="object")return false;
 const n=v as NavigationContent;
 return (["header","footer","quick"] as const).every(zone=>{
  const list=n[zone];if(!Array.isArray(list)||list.length<1||list.length>(zone==="header"?8:zone==="quick"?4:16))return false;
  const ids=new Set<string>(),catalogs=new Set<string>();
  return list.every(x=>{
   if(!x||typeof x.id!=="string"||!x.id||x.id.length>64||ids.has(x.id)||!targets.includes(x.target))return false;
   ids.add(x.id);
   if(zone==="header"&&(x.target==="rentals"||x.target==="sales")){if(catalogs.has(x.target))return false;catalogs.add(x.target);}
   return typeof x.url==="string"&&(x.target!=="custom"||validUrl(x.url))&&(x.target!=="internal"||validInternalPath(x.url))&&!!x.labels&&
    (["bg","en","el","sr"] as const).every(l=>typeof x.labels[l]==="string"&&x.labels[l].length<=60)&&!!x.labels.bg.trim();
  });
 });
}
export type ResolvedEntry={key:string;href:string;label:string;kind:"rentals"|"sales"|null;external:boolean};
export function resolveEntries(list:NavEntry[],locale:Locale):ResolvedEntry[]{
 return list.map(x=>({key:x.id,href:x.target==="custom"?x.url:x.target==="internal"?localizeInternalPath(locale,x.url):hrefFor(locale,targetPaths[x.target]),
  label:x.labels[locale]||x.labels.bg||targetLabel(x.target,locale),
  kind:x.target==="rentals"||x.target==="sales"?x.target:null,external:x.target==="custom"}));
}
export function entryActive(path:string,item:ResolvedEntry){
 return !item.external&&(path===item.href||(item.href.split("/").length>2&&path.startsWith(item.href+"/")));
}
