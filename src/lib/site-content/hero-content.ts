import type {Locale} from "@/config/locales";
import {getDictionary} from "@/lib/i18n";
import {HERO_SECTIONS,type HeroSection} from "@/services/legacy-catalog/hero-model";

export const heroLocales=["bg","en","el","sr"] as const;
export type HeroText={kicker:string;title:string;description:string;primary:string;secondary:string};
export type HeroDocument={slides:Record<HeroSection,{imageKey:string|null;text:Record<Locale,HeroText>}>};
export const heroImageKey=/^hero\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
export function defaultHero():HeroDocument {
 const slides={} as HeroDocument["slides"];
 for(const [index,key] of HERO_SECTIONS.entries()){
  const text={} as Record<Locale,HeroText>;
  for(const locale of heroLocales){
   const t=getDictionary(locale),c=t.hero;
   text[locale]={kicker:t.nav[key],title:key==="sales"?t.brand.slogan:c.titles[index],
    description:c.descriptions[index],primary:c.calls[index],
    secondary:key==="rentals"?t.actions.sales:key==="sales"?t.actions.rentals:key==="service"?c.mobileService:t.actions.contact};
  }
  slides[key]={imageKey:null,text};
 }
 return {slides};
}
export function validHero(value:unknown):value is HeroDocument {
 if(!value||typeof value!=="object")return false;
 const slides=(value as HeroDocument).slides;
 if(!slides||typeof slides!=="object"||Object.keys(slides).length!==HERO_SECTIONS.length)return false;
 return HERO_SECTIONS.every(key=>{
  const slide=slides[key];
  if(!slide||!(slide.imageKey===null||typeof slide.imageKey==="string"&&heroImageKey.test(slide.imageKey))||!slide.text)return false;
  return heroLocales.every(locale=>{
   const t=slide.text[locale];
   return t&&(["kicker","title","description","primary","secondary"] as const).every(field=>
    typeof t[field]==="string"&&t[field].trim().length>0&&t[field].length<=(field==="description"?1200:160));
  });
 });
}
export type HeroRecord={version:number;draft:HeroDocument|null;published:HeroDocument|null;publishedVersion:number|null;
 history:{version:number;publishedAt:string;content:HeroDocument}[]};
