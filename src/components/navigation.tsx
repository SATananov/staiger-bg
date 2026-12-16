"use client";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { useState } from "react";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import type { Locale } from "@/config/locales";
import { localeNames,locales } from "@/config/locales";
import { getDictionary,getLocalizedHref } from "@/lib/i18n";
import { getCategories } from "@/services/catalog";
import { navigation,hrefFor } from "@/lib/routes";
export function LanguageSwitcher({locale}:{locale:Locale}) { const pathname=usePathname();const router=useRouter();const t=getDictionary(locale);return <nav className="language-switcher" aria-label={t.labels.language}>{locales.map(language=><button type="button" key={language} aria-label={localeNames[language]} aria-pressed={language===locale} className={language===locale?"is-active":""} onClick={()=>{router.push(getLocalizedHref(language,pathname,window.location.search,window.location.hash));}}>{language.toUpperCase()}</button>)}</nav>; }
export function MobileNavigation({locale,categories}:{locale:Locale;categories?:Record<CatalogKind,Pick<EquipmentCategory,"id"|"slug"|"name">[]>}) { const [open,setOpen]=useState(false);const t=getDictionary(locale);return <div className="mobile-navigation"><button className="menu-toggle" type="button" aria-expanded={open} aria-controls="mobile-menu" aria-label={open?t.actions.close:t.actions.menu} onClick={()=>setOpen(!open)}><span/><span/><span/></button>{open&&<nav id="mobile-menu" className="mobile-menu" aria-label={t.labels.mainNavigation}><ul>{navigation.map(item=><li key={item.key}><Link href={hrefFor(locale,item.href)} onClick={()=>setOpen(false)}>{t.nav[item.key]}</Link>{(item.key==="sales"||item.key==="rentals")&&<details className="mobile-category-disclosure"><summary>{t.labels.categories}</summary>{(categories?.[item.key]??getCategories(item.key,locale)).map(category=><Link key={category.id} href={hrefFor(locale,`${item.href}/category/${category.slug}`)} onClick={()=>setOpen(false)}>{category.name}</Link>)}</details>}</li>)}</ul></nav>}</div>; }

export function MobileShortcutNavigation({locale}:{locale:Locale}) {
  const t=getDictionary(locale),pathname=usePathname();
  const items=[{href:"",label:t.nav.home,icon:"⌂"},{href:"/rentals",label:t.nav.rentals,icon:"▤"},{href:"/sales",label:t.nav.sales,icon:"▣"},{href:"/contacts",label:t.nav.contacts,icon:"☎"}];
  return <nav className="mobile-bottom-navigation" aria-label={t.labels.quickNavigation}>{items.map(item=>{const href=hrefFor(locale,item.href),active=pathname===href||(item.href!==""&&pathname.startsWith(`${href}/`));return <Link key={item.href} href={href} aria-current={active?"page":undefined}><span aria-hidden="true">{item.icon}</span><small>{item.label}</small></Link>;})}</nav>;
}
