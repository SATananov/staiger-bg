import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/config/locales";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { CategoryIcon } from "@/components/category-visual";
import styles from "./catalog-landing.module.css";

const labels = {
  bg:{browse:"Категории",offers:"Обяви",search:"Търсене в каталога",placeholder:"Марка, модел или наименование",sort:"Подреждане"},
  en:{browse:"Categories",offers:"Listings",search:"Search the catalogue",placeholder:"Brand, model or name",sort:"Sort by"},
  el:{browse:"Κατηγορίες",offers:"Αγγελίες",search:"Αναζήτηση στον κατάλογο",placeholder:"Μάρκα, μοντέλο ή όνομα",sort:"Ταξινόμηση"},
  sr:{browse:"Kategorije",offers:"Oglasi",search:"Pretraga kataloga",placeholder:"Marka, model ili naziv",sort:"Sortiranje"}
};
export function CatalogLanding({locale,kind,categories,query,categoryCards,children}:{
  locale:Locale;kind:CatalogKind;categories:EquipmentCategory[];query:Record<string,string|string[]|undefined>;categoryCards:ReactNode;children:ReactNode
}) {
  const t=getDictionary(locale),copy=labels[locale],root=kind==="sales"?"/sales":"/rentals";
  const value=(key:string)=>typeof query[key]==="string"?query[key] as string:"";
  const selected=categories.some(c=>c.slug===value("category"))?value("category"):"";
  return <div className={styles.landing}>
    <form className={styles.search} action={hrefFor(locale,root)} method="get">
      <label>{copy.search}<input name="q" type="search" defaultValue={value("q").slice(0,120)} maxLength={120} placeholder={copy.placeholder}/></label>
      <label>{t.labels.categories}<select name="category" defaultValue={selected}><option value="">{t.labels.allCategories}</option>{categories.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
      <label>{copy.sort}<select name="sort" defaultValue={value("sort")==="title"?"title":""}><option value="">{t.labels.recommended}</option><option value="title">{locale==="bg"?"По наименование":locale==="en"?"By name":locale==="el"?"Κατά όνομα":"Po nazivu"}</option></select></label>
      <button className="button" type="submit">{t.actions.search}</button>
    </form>
    <div className={styles.layout}>
      <aside className={styles.sidebar}><h2>{copy.browse}</h2><nav aria-label={copy.browse}><ul>
        <li><Link href={hrefFor(locale,root)} aria-current={!selected?"page":undefined}><span className={styles.icon}><CategoryIcon slug="equipment"/></span>{t.labels.allCategories}</Link></li>
        {categories.map(c=><li key={c.id}><Link href={hrefFor(locale,root+"/category/"+c.slug)} aria-current={selected===c.slug?"page":undefined}><span className={styles.icon}><CategoryIcon slug={c.slug}/></span>{c.name}</Link></li>)}
      </ul></nav></aside>
      <div className={styles.content}>
        {!selected&& !value("q")&&<section aria-label={copy.browse}><h2>{copy.browse}</h2>{categoryCards}</section>}
        <section className={styles.offers}><h2>{copy.offers}</h2>{children}</section>
      </div>
    </div>
  </div>;
}
