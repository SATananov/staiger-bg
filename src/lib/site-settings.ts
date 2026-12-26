import type {Locale} from "@/config/locales";
import {contacts} from "@/services/company";
import {getDictionary} from "@/lib/i18n";

export const contactKeys=["rentalsPhone","salesPhone","servicePhone","mobileServicePhone","officeEmail","serviceEmail"] as const;
export type ContactKey=typeof contactKeys[number];
export type SiteSettings={
 contacts:Record<ContactKey,string>;
 text:Record<Locale,{descriptor:string;slogan:string;locations:string;footerNote:string}>;
};
export const defaultSiteSettings:SiteSettings={
 contacts:{rentalsPhone:contacts.rentalsPhone,salesPhone:contacts.salesPhone,servicePhone:contacts.servicePhone,mobileServicePhone:contacts.mobileServicePhone,officeEmail:contacts.officeEmail,serviceEmail:contacts.serviceEmail},
 text:{
  bg:{descriptor:getDictionary("bg").brand.descriptor,slogan:getDictionary("bg").brand.slogan,locations:"София · Кърджали",footerNote:""},
  en:{descriptor:getDictionary("en").brand.descriptor,slogan:getDictionary("en").brand.slogan,locations:"Sofia · Kardzhali",footerNote:""},
  el:{descriptor:getDictionary("el").brand.descriptor,slogan:getDictionary("el").brand.slogan,locations:"Σόφια · Κάρτζαλι",footerNote:""},
  sr:{descriptor:getDictionary("sr").brand.descriptor,slogan:getDictionary("sr").brand.slogan,locations:"Sofija · Krdžali",footerNote:""}
 }
};
export function validSettings(value:unknown):value is SiteSettings{
 if(!value||typeof value!=="object")return false;
 const s=value as SiteSettings;
 if(!s.contacts||!s.text)return false;
 if(!contactKeys.every(k=>typeof s.contacts[k]==="string"&&s.contacts[k].length>0&&s.contacts[k].length<=160))return false;
 if(!["officeEmail","serviceEmail"].every(k=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.contacts[k as ContactKey])))return false;
 if(!contactKeys.filter(k=>k.endsWith("Phone")).every(k=>/^[+\d ()-]{5,40}$/.test(s.contacts[k])))return false;
 return (["bg","en","el","sr"] as const).every(l=>s.text[l]&&(["descriptor","slogan","locations","footerNote"] as const).every(k=>typeof s.text[l][k]==="string"&&s.text[l][k].length<=500));
}
