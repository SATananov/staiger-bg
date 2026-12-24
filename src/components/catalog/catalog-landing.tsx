import Link from "next/link";
import {parseAvailability} from "@/services/catalog-availability";
import type { ReactNode } from "react";
import type { Locale } from "@/config/locales";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { CategoryIcon } from "@/components/catalog/category-visual";
import { CatalogSmartSearch } from "@/components/catalog/catalog-smart-search";
import { type CatalogFacetIndex, facetsFor, parseCatalogFilters } from "@/services/catalog-smart-filters";
import { catalogVisualCopy } from "@/services/industrial-catalog";
import styles from "./catalog-landing.module.css";

const labels = {
  bg:{browse:"Категории",offers:"Обяви"},
  en:{browse:"Categories",offers:"Listings"},
  el:{browse:"Κατηγορίες",offers:"Αγγελίες"},
  sr:{browse:"Kategorije",offers:"Oglasi"}
};
export function CatalogLanding({locale,kind,categories,query,categoryCards,children,index,counts,availabilityFilter=false}:{
  locale:Locale;kind:CatalogKind;categories:EquipmentCategory[];query:Record<string,string|string[]|undefined>;categoryCards:ReactNode;children:ReactNode;index:CatalogFacetIndex;counts?:Record<string,number>;availabilityFilter?:boolean
}) {
  const t=getDictionary(locale),copy=labels[locale],root=kind==="sales"?"/sales":"/rentals";
  const value=(key:string)=>typeof query[key]==="string"?query[key] as string:"";
  const selected=categories.some(c=>c.slug===value("category"))?value("category"):"";
  const availability=availabilityFilter?parseAvailability(value("availability")):"";
  const suffix=availability?"?availability="+availability:"";
  const visualCopy=catalogVisualCopy[locale], active=parseCatalogFilters(query,facetsFor(index,selected)), showCategories=!selected&&!value("q").trim()&&!active.length&&!availability;

  return <div className={styles.landing} data-catalog-kind={kind}>
    <CatalogSmartSearch key={JSON.stringify(query)} locale={locale} categories={categories} query={query} index={index} action={hrefFor(locale,root)} selected={selected} availabilityFilter={availabilityFilter}/>
    <div className={styles.layout}>
      <aside className={styles.sidebar}><h2>{copy.browse}</h2><nav aria-label={copy.browse}><ul>
        <li><Link prefetch={false} href={hrefFor(locale,root)+suffix} aria-current={!selected?"page":undefined}><span className={styles.icon}><CategoryIcon slug="equipment"/></span>{t.labels.allCategories}</Link></li>
        {categories.map(c=><li key={c.id}><Link prefetch={false} href={hrefFor(locale,root+"/category/"+c.slug)+suffix} aria-current={selected===c.slug?"page":undefined}><span className={styles.icon}><CategoryIcon slug={c.slug}/></span>{c.name}{counts&&<span className={styles.categoryCount}>{counts[c.slug]}</span>}</Link></li>)}
      </ul></nav></aside>
      <div className={styles.content}>
        {showCategories&&categories.length>0&&<section className={styles.categorySection} aria-label={copy.browse}><div className={styles.sectionBar}><h2>{copy.browse} <span className={styles.count}>({categories.length})</span></h2><a href="#catalog-offers" className={styles.sectionLink}>{visualCopy.listings} <span aria-hidden="true">↓</span></a></div>{categoryCards}</section>}
        <section className={styles.offers} id="catalog-offers"><div className={styles.sectionBar}><h2>{copy.offers}</h2><Link className={styles.sectionLink} href={hrefFor(locale,"/contacts")}>{t.actions.contact} <span aria-hidden="true">→</span></Link></div>{children}</section>
      </div>
    </div>
  </div>;
}

