import Link from "next/link";
import {parseAvailability,matchesAvailability} from "@/services/catalog-availability";
import type { Locale } from "@/config/locales";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import type { CloudCatalog } from "@/services/cloud-catalog/model";
import { CatalogSmartSearch } from "@/components/catalog/catalog-smart-search";
import { buildCatalogFacets, facetsFor, parseCatalogFilters, matchesCatalogFilters, appendCatalogFilters } from "@/services/catalog-smart-filters";
import { selectCloudOffers } from "@/services/cloud-catalog/ui-model";

import { pageOffers } from "@/services/legacy-catalog/model";
import { hrefFor } from "@/lib/routes";
import { getDictionary } from "@/lib/i18n";
import { DeferredCloudMachines } from "@/components/catalog/deferred-cloud-collection";
import { EmptyState, publicCopy } from "@/components/shared/ui";

type Search = Record<string,string|string[]|undefined>;
const param=(query:Search,key:string):string=>{const value=query[key];return typeof value==="string"?value:"";};
const copy={bg:{results:"Предложения",title:"По наименование"},en:{results:"Offers",title:"By name"},el:{results:"Προσφορές",title:"Κατά όνομα"},sr:{results:"Ponude",title:"Po nazivu"}};
export async function CloudCatalogGrid({catalog,kind,locale,categories,category,query={}}:{catalog:CloudCatalog;kind:CatalogKind;locale:Locale;categories:EquipmentCategory[];category?:string;query?:Search}) {
  const t=getDictionary(locale),q=param(query,"q").slice(0,120),requested=param(query,"category"),selected=category??(categories.some(c=>c.slug===requested)?requested:""),sort=param(query,"sort")==="title"?"title":"";
  const availability=parseAvailability(param(query,"availability"));
  const index=buildCatalogFacets(categories,catalog.offers.map(offer=>offer.machine),locale,catalog.filterDefinitions);
  const active=parseCatalogFilters(query,facetsFor(index,selected));
  const result=pageOffers(selectCloudOffers(catalog,kind,selected||undefined,q,sort,locale).filter(offer=>matchesCatalogFilters(offer.machine,active)&&matchesAvailability(offer.machine.calendar,availability)),param(query,"page"));
  const machines=result.items.map(offer=>offer.machine);
  const root=kind==="sales"?"/sales":"/rentals",action=hrefFor(locale,category?`${root}/category/${category}`:root);
  const href=(page:number)=>{const p=new URLSearchParams();if(q)p.set("q",q);if(!category&&selected)p.set("category",selected);if(sort)p.set("sort",sort);if(availability)p.set("availability",availability);appendCatalogFilters(p,active);if(page>1)p.set("page",String(page));return `${action}${p.size?`?${p}`:""}`;};
  return <>{category&&<CatalogSmartSearch key={JSON.stringify(query)} locale={locale} categories={categories} query={query} index={index} action={action} selected={selected} fixedCategory availabilityFilter/>}<p>{copy[locale].results}: {result.total}</p>{machines.length?<DeferredCloudMachines machines={machines} locale={locale} className="catalog-categories"/>:<EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/>}<nav className="pagination" aria-label={t.labels.pages}>{result.page>1?<Link href={href(result.page-1)}>←</Link>:<span aria-disabled="true">←</span>}<p>{result.page} / {result.pages}</p>{result.page<result.pages?<Link href={href(result.page+1)}>→</Link>:<span aria-disabled="true">→</span>}</nav></>;
}

