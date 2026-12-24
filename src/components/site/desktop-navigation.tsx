"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CatalogKind } from "@/types/equipment";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { getCategories } from "@/services/catalog";
import { industrialNavigation, navigationActive, navigationCategories, navigationCategoryGroups, navigationCategoryHref, type NavigationCategories } from "@/services/industrial-navigation";
import styles from "./industrial-navigation.module.css";

const representative = {
  bg: "Изображенията са представителни.",
  en: "Images are illustrative.",
  el: "Οι εικόνες είναι ενδεικτικές.",
  sr: "Slike su ilustrativne.",
} satisfies Record<Locale, string>;

export function DesktopNavigation({locale,categories}:{locale:Locale;categories?:NavigationCategories}) {
  const t = getDictionary(locale), pathname = usePathname(), router = useRouter();
  const [disclosure, setDisclosure] = useState<{kind: CatalogKind; path: string} | null>(null);
  const expanded = disclosure?.path === pathname ? disclosure.kind : null;
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setDisclosure(null);
    };
    const breakpoint = window.matchMedia("(min-width: 1200px)");
    const resize = () => { if (!breakpoint.matches) setDisclosure(null); };
    document.addEventListener("pointerdown", dismiss);
    breakpoint.addEventListener("change", resize);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      breakpoint.removeEventListener("change", resize);
    };
  }, [expanded]);

  return <nav ref={root} className={styles.desktop} aria-label={t.labels.mainNavigation}>
    <ul className={styles.navList}>{industrialNavigation.map(item => {
      const active = navigationActive(pathname, locale, item.href);
      const kind = item.key === "sales" || item.key === "rentals" ? item.key : null;
      const isExpanded = kind !== null && expanded === kind;
      const groups = isExpanded && kind ? navigationCategoryGroups(navigationCategories(categories, kind, () => getCategories(kind, locale)), kind) : null;
      const panelId = kind ? `industrial-categories-${kind}` : undefined;
      return <li key={item.key} className={styles.navItem}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDisclosure(null); }}
        onKeyDown={event => {
          if (event.key === "Escape" && isExpanded) {
            event.preventDefault();
            setDisclosure(null);
            event.currentTarget.querySelector<HTMLButtonElement>("button")?.focus();
          }
        }}>
        <div className={styles.navRow} data-active={active} data-open={isExpanded}>
          <Link prefetch={false} onMouseEnter={() => router.prefetch(hrefFor(locale,item.href))} onFocus={() => router.prefetch(hrefFor(locale,item.href))} className={styles.navLink} href={hrefFor(locale,item.href)} aria-current={active ? "page" : undefined} onClick={() => setDisclosure(null)}>{t.nav[item.key]}</Link>
          {kind && <button className={styles.disclosure} type="button" aria-label={`${t.nav[item.key]} — ${t.labels.categories}`} aria-expanded={isExpanded} aria-controls={isExpanded ? panelId : undefined}
            onClick={() => setDisclosure(isExpanded ? null : {kind,path:pathname})}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg>
          </button>}
        </div>
        {kind && groups && <div className={styles.mega} id={panelId}>
          <div className={styles.megaHead}>
            <h2>{kind === "sales" ? t.labels.salesTitle : t.labels.rentalsTitle}</h2>
            <Link prefetch={false} href={hrefFor(locale,item.href)} className={styles.megaCta} onClick={() => setDisclosure(null)}>{kind === "sales" ? t.actions.sales : t.actions.rentals}<span aria-hidden="true">→</span></Link>
          </div>
          {groups.featured.length > 0 && <div className={styles.megaFeatured}>
            {groups.featured.map(({category,image}) => <Link key={category.id} href={navigationCategoryHref(locale,kind,category.slug)} prefetch={false} onClick={() => setDisclosure(null)} className={styles.megaCard}>
              <span className={styles.megaPhoto}><Image src={image} alt="" fill sizes="(max-width: 1400px) 25vw, 260px" unoptimized/></span>
              <span className={styles.megaCardTitle}>{category.name}<span aria-hidden="true">↗</span></span>
            </Link>)}
          </div>}
          {groups.remaining.length > 0 && <ul className={styles.megaCategories}>{groups.remaining.map(category =>
            <li key={category.id}><Link href={navigationCategoryHref(locale,kind,category.slug)} prefetch={false} onClick={() => setDisclosure(null)}>{category.name}<span aria-hidden="true">→</span></Link></li>
          )}</ul>}
          {groups.featured.length > 0 && <p className={styles.megaNote}>{representative[locale]}</p>}
        </div>}
      </li>;
    })}</ul>
  </nav>;
}
