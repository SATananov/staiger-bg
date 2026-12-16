"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { navigation,hrefFor } from "@/lib/routes";
import { getCategories } from "@/services/catalog";
export function DesktopNavigation({locale,categories}:{locale:Locale;categories?:Record<CatalogKind,Pick<EquipmentCategory,"id"|"slug"|"name">[]>}) {
  const t=getDictionary(locale),segments=usePathname().split("/").filter(Boolean),pathname=`/${segments.slice(1).join("/")}`;
  const [expanded,setExpanded]=useState<string|null>(null);
  return <nav className="desktop-navigation" aria-label={t.labels.mainNavigation}><ul>{navigation.map(item=>{
    const active=item.href===""?pathname==="/":pathname===item.href||pathname.startsWith(`${item.href}/`);
    const kind=item.key==="sales"||item.key==="rentals"?item.key:null;
    return <li key={item.key} className="nav-item" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setExpanded(null);}} onKeyDown={e=>{if(e.key==="Escape"){setExpanded(null);e.currentTarget.querySelector<HTMLButtonElement>("button")?.focus();}}}>
      <div className="nav-item__row"><Link href={hrefFor(locale,item.href)} onClick={()=>setExpanded(null)} className={`nav-link${item.key==="rentals"?" nav-link--rentals":""}${active?" is-active":""}`} aria-current={active?"page":undefined}>{t.nav[item.key]}</Link>{kind&&<button type="button" className="nav-disclosure" aria-label={`${t.nav[item.key]} — ${t.labels.categories}`} aria-expanded={expanded===kind} aria-controls={`nav-categories-${kind}`} onClick={()=>setExpanded(v=>v===kind?null:kind)}>⌄</button>}</div>
      {kind&&expanded===kind&&<div className="nav-dropdown" id={`nav-categories-${kind}`}><Link className="nav-dropdown__all" href={hrefFor(locale,item.href)} onClick={()=>setExpanded(null)}>{t.nav[item.key]} →</Link>{(categories?.[kind]??getCategories(kind,locale)).map(category=><Link key={category.id} href={hrefFor(locale,`${item.href}/category/${category.slug}`)} onClick={()=>setExpanded(null)}>{category.name}</Link>)}</div>}
    </li>;
  })}</ul></nav>;
}
