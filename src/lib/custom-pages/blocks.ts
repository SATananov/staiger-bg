import {locales,type Locale} from "@/config/locales";
import type {PageText,CustomContent} from "./model";
export type Template="standard"|"service"|"gallery";
export type BlockKind="text"|"image-left"|"image-right"|"gallery"|"contact";
export type Block={id:string;kind:BlockKind;visible:boolean;texts:Record<Locale,PageText>;images:string[];url:string};
export const kinds:BlockKind[]=["text","image-left","image-right","gallery","contact"];
export const labels:Record<BlockKind,string>={text:"Текст", "image-left":"Снимка вляво", "image-right":"Снимка вдясно",gallery:"Галерия",contact:"Контакт"};
export const templates:Record<Template,BlockKind[]>={standard:["text","image-right"],service:["text","image-left","contact"],gallery:["gallery","text"]};
export const templateNames:Record<Template,string>={standard:"Стандартна страница",service:"Услуга",gallery:"Галерия / Проект"};
export function newBlock(kind:BlockKind):Block{
 return {id:crypto.randomUUID(),kind,visible:true,texts:Object.fromEntries(locales.map(l=>[l,{title:"",lead:"",body:""}])) as Record<Locale,PageText>,images:[],url:""};
}
export function imageOk(s:unknown):s is string{
 return typeof s==="string"&&s.length<=300&&(/^\/images\/[a-zA-Z0-9/_.,-]+\.(webp|png|jpg|jpeg)$/.test(s)&&!s.includes("..")||/^upload:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s));
}
export function linkOk(s:unknown):s is string{
 return typeof s==="string"&&s.length<=500&&(/^(\/(?!\/)[a-zA-Z0-9/_?=&%#.-]+|https:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?(?:\/[a-zA-Z0-9/_?=&%#.-]*)?)$/.test(s))&&!s.includes("..");
}
export function blocksOk(c:CustomContent):boolean{
 if(c.template!==undefined&&!["standard","service","gallery"].includes(c.template))return false;
 if(c.blocks===undefined)return true;
 return Array.isArray(c.blocks)&&c.blocks.length<=20&&c.blocks.every(b=>
  !!b&&typeof b.id==="string"&&/^[0-9a-f-]{36}$/.test(b.id)&&kinds.includes(b.kind)&&typeof b.visible==="boolean"&&
  Array.isArray(b.images)&&b.images.length<=6&&b.images.every(imageOk)&&typeof b.url==="string"&&(!b.url||linkOk(b.url))&&
  !!b.texts&&locales.every(l=>{const t=b.texts[l];return !!t&&typeof t.title==="string"&&t.title.length<=100&&typeof t.lead==="string"&&t.lead.length<=500&&typeof t.body==="string"&&t.body.length<=30000;})
 )&&new Set(c.blocks.map(b=>b.id)).size===c.blocks.length;
}
export function imageSrc(image:string,slug?:string):string{
 if(!image.startsWith("upload:"))return image;
 return "/api/custom-page-cover?"+(slug?"slug="+encodeURIComponent(slug)+"&":"")+"id="+image.slice(7);
}
