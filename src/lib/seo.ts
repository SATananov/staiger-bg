import type { Metadata } from "next";
import type { Locale } from "@/config/locales";
import { site } from "@/config/site";
import { getDictionary } from "@/lib/i18n";
export function metadataFor(locale: Locale): Metadata {
  const title={bg:"STAIGER BG | Щайгер БГ",en:"STAIGER BG | Lifting and construction equipment",el:"STAIGER BG | Ανυψωτικός εξοπλισμός",sr:"STAIGER BG | Oprema za dizanje i građevinu"}[locale];
  const description=getDictionary(locale).home.intro;
  return {metadataBase:site.publicUrl?new URL(site.publicUrl):undefined,title:{default:title,template:"%s | STAIGER BG"},description,robots:{index:false,follow:false},openGraph:{type:"website",title,description},icons:{icon:{url:"/favicon.ico?v=2",type:"image/x-icon"},apple:"/apple-icon.png"}};
}

type PageKey="home"|"sales"|"rentals"|"service"|"mobileService"|"transport"|"projects"|"about"|"contacts"|"category"|"machine"|"specifications"|"privacy"|"terms";
const pageTitles:Record<Locale,Record<PageKey,string>>={
  bg:{home:"Продажба и наем на техника",sales:"Техника за продажба",rentals:"Техника под наем",service:"Сервиз",mobileService:"Мобилен сервиз",transport:"Транспорт",projects:"Проекти",about:"За нас",contacts:"Контакти",category:"Категория техника",machine:"Детайли за техника",specifications:"Технически характеристики",privacy:"Поверителност",terms:"Условия"},
  en:{home:"Equipment sales and rental",sales:"Equipment for sale",rentals:"Rental equipment",service:"Service",mobileService:"Mobile service",transport:"Transport",projects:"Projects",about:"About us",contacts:"Contacts",category:"Equipment category",machine:"Equipment details",specifications:"Technical specifications",privacy:"Privacy",terms:"Terms"},
  el:{home:"Πώληση και ενοικίαση εξοπλισμού",sales:"Εξοπλισμός προς πώληση",rentals:"Εξοπλισμός προς ενοικίαση",service:"Σέρβις",mobileService:"Κινητό σέρβις",transport:"Μεταφορές",projects:"Έργα",about:"Σχετικά",contacts:"Επικοινωνία",category:"Κατηγορία εξοπλισμού",machine:"Στοιχεία εξοπλισμού",specifications:"Τεχνικά χαρακτηριστικά",privacy:"Απόρρητο",terms:"Όροι"},
  sr:{home:"Prodaja i najam opreme",sales:"Oprema za prodaju",rentals:"Oprema za iznajmljivanje",service:"Servis",mobileService:"Mobilni servis",transport:"Transport",projects:"Projekti",about:"O nama",contacts:"Kontakt",category:"Kategorija opreme",machine:"Detalji opreme",specifications:"Tehničke specifikacije",privacy:"Privatnost",terms:"Uslovi"},
};
export function metadataForPage(locale:Locale,key:PageKey,path:string,customTitle?:string):Metadata {
  const title=customTitle??pageTitles[locale][key];
  const localized=(language:Locale)=>`/${language}${path}`;
  return {...metadataFor(locale),title,alternates:{canonical:localized(locale),languages:{bg:localized("bg"),en:localized("en"),el:localized("el"),sr:localized("sr")}},openGraph:{type:"website",title,description:pageTitles[locale][key]}};
}
