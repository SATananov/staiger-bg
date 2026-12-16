import Link from "next/link";
import type { Locale } from "@/config/locales";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import type { CloudCatalog } from "@/services/cloud-catalog/model";
import { hydrateCloudOffers, selectCloudOffers } from "@/services/cloud-catalog/ui-model";
import { readCloudOfferGallery } from "@/services/cloud-catalog/ui-server";
import { pageOffers } from "@/services/legacy-catalog/model";
import { hrefFor } from "@/lib/routes";
import { getDictionary } from "@/lib/i18n";
import { MachineCollection } from "@/components/public-catalog-collections";
import { EmptyState, publicCopy } from "@/components/ui";

type Search = Record<string,string|string[]|undefined>;
const param=(query:Search,key:string):string=>{const value=query[key];return typeof value==="string"?value:"";};
const copy={bg:{results:"Предложения",title:"По наименование"},en:{results:"Offers",title:"By name"},el:{results:"Προσφορές",title:"Κατά όνομα"},sr:{results:"Ponude",title:"Po nazivu"}};
export async function CloudCatalogGrid({catalog,kind,locale,categories,category,query={}}:{catalog:CloudCatalog;kind:CatalogKind;locale:Locale;categories:EquipmentCategory[];category?:string;query?:Search}) {
  const t=getDictionary(locale),q=param(query,"q").slice(0,120),requested=param(query,"category"),selected=category??(categories.some(c=>c.slug===requested)?requested:""),sort=param(query,"sort")==="title"?"title":"";
  const result=pageOffers(selectCloudOffers(catalog,kind,selected||undefined,q,sort,locale),param(query,"page"));
  const machines=await hydrateCloudOffers(result.items,readCloudOfferGallery);
  const root=kind==="sales"?"/sales":"/rentals",action=hrefFor(locale,category?`${root}/category/${category}`:root);
  const href=(page:number)=>{const p=new URLSearchParams();if(q)p.set("q",q);if(!category&&selected)p.set("category",selected);if(sort)p.set("sort",sort);if(page>1)p.set("page",String(page));return `${action}${p.size?`?${p}`:""}`;};
  return <><form className="catalog-filters" action={action} method="get"><label className="filter-search"><span>{t.actions.search}</span><input name="q" type="search" defaultValue={q} maxLength={120}/></label>{!category&&<label><span>{t.labels.categories}</span><select name="category" defaultValue={selected}><option value="">{t.labels.allCategories}</option>{categories.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>}<label><span>{t.labels.sort}</span><select name="sort" defaultValue={sort}><option value="">{t.labels.recommended}</option><option value="title">{copy[locale].title}</option></select></label><button className="button button--secondary" type="submit">{t.actions.search}</button></form><p>{copy[locale].results}: {result.total}</p>{machines.length?<MachineCollection machines={machines} locale={locale} className="catalog-categories"/>:<EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/>}<nav className="pagination" aria-label={t.labels.pages}>{result.page>1?<Link href={href(result.page-1)}>←</Link>:<span aria-disabled="true">←</span>}<p>{result.page} / {result.pages}</p>{result.page<result.pages?<Link href={href(result.page+1)}>→</Link>:<span aria-disabled="true">→</span>}</nav></>;
}
