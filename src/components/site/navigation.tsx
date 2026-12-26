"use client";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/config/locales";
import { localeNames,locales } from "@/config/locales";
import { getDictionary,getLocalizedHref } from "@/lib/i18n";
import { getCategories } from "@/services/catalog";
import { navigationCategories, navigationCategoryHref, type NavigationCategories } from "@/services/industrial-navigation";
import {defaultNavigation,resolveEntries,entryActive,type ResolvedEntry} from "@/lib/site-navigation/navigation-model";
import { contacts } from "@/services/company";
import styles from "./industrial-navigation.module.css";
export function LanguageSwitcher({locale}:{locale:Locale}) { const pathname=usePathname();const router=useRouter();const t=getDictionary(locale);return <nav className="language-switcher" aria-label={t.labels.language}>{locales.map(language=><button type="button" key={language} aria-label={localeNames[language]} aria-pressed={language===locale} className={language===locale?"is-active":""} onClick={()=>{router.push(getLocalizedHref(language,pathname,window.location.search,window.location.hash));}}>{language.toUpperCase()}</button>)}</nav>; }
export function MobileNavigation({locale,categories,links=resolveEntries(defaultNavigation().header,locale)}:{locale:Locale;categories?:NavigationCategories;links?:ResolvedEntry[]}) {
  const pathname=usePathname(),t=getDictionary(locale);
  const [openPath,setOpenPath]=useState<string|null>(null);
  const open=openPath===pathname;
  const root=useRef<HTMLDivElement>(null),toggle=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open)return;
    const dismiss=(event:PointerEvent)=>{
      if(event.target instanceof Node&&!root.current?.contains(event.target))setOpenPath(null);
    };
    const breakpoint=window.matchMedia("(min-width: 1200px)");
    const resize=()=>{if(breakpoint.matches)setOpenPath(null);};
    document.addEventListener("pointerdown",dismiss);
    breakpoint.addEventListener("change",resize);
    return()=>{
      document.removeEventListener("pointerdown",dismiss);
      breakpoint.removeEventListener("change",resize);
    };
  },[open]);
  return <div ref={root} className={styles.mobile} onKeyDown={event=>{
    if(event.key==="Escape"&&open){event.preventDefault();setOpenPath(null);toggle.current?.focus();}
  }} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setOpenPath(null);}}>
    <button ref={toggle} className={styles.mobileToggle} type="button" aria-expanded={open} aria-controls={open?"industrial-mobile-menu":undefined} aria-label={open?t.actions.close:t.actions.menu} onClick={()=>setOpenPath(open?null:pathname)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        {open?<path d="m6 6 12 12M18 6 6 18"/>:<path d="M4 6h16M4 12h16M4 18h16"/>}
      </svg>
    </button>
    {open&&<nav id="industrial-mobile-menu" className={styles.mobilePanel} aria-label={t.labels.mainNavigation}>
      <ul className={styles.mobileList}>{links.map(item=>{
        const kind=item.kind;
        const active=entryActive(pathname,item);
        const available=kind?navigationCategories(categories,kind,()=>getCategories(kind,locale)):[];
        return <li key={item.key}>
          <Link prefetch={false} className={styles.mobileLink} href={item.href} aria-current={active?"page":undefined} onClick={()=>setOpenPath(null)}>{item.label}<span aria-hidden="true">→</span></Link>
          {kind&&available.length>0&&<details className={styles.mobileCategories}>
            <summary>{t.labels.categories}</summary>
            {available.map(category=><Link key={category.id} href={navigationCategoryHref(locale,kind,category.slug)} prefetch={false} onClick={()=>setOpenPath(null)}>{category.name}</Link>)}
          </details>}
        </li>;
      })}</ul>
      <div className={styles.mobileContacts}>
        <a href={`tel:${contacts.rentalsPhone.replaceAll(" ","")}`}>{t.nav.rentals}: {contacts.rentalsPhone}</a>
        <a href={`tel:${contacts.salesPhone.replaceAll(" ","")}`}>{t.nav.sales}: {contacts.salesPhone}</a>
        <a href={`mailto:${contacts.officeEmail}`}>{contacts.officeEmail}</a>
      </div>
    </nav>}
  </div>;
}

export function MobileShortcutNavigation({locale,links=resolveEntries(defaultNavigation().quick,locale)}:{locale:Locale;links?:ResolvedEntry[]}) {
 const t=getDictionary(locale),pathname=usePathname();
 const icons:Record<string,string>={home:"⌂",rentals:"▤",sales:"▣",contacts:"☎"};
 return <nav className="mobile-bottom-navigation" aria-label={t.labels.quickNavigation}>{links.map(item=>
  <Link key={item.key} href={item.href} aria-current={entryActive(pathname,item)?"page":undefined}>
   <span aria-hidden="true">{icons[item.key]??"→"}</span><small>{item.label}</small>
  </Link>)}</nav>;
}
