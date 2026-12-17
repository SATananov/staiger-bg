import type { Locale } from "../../config/locales";
import type { CatalogKind, EquipmentCategory, Machine, MachineImage } from "../../types/equipment";
import type { CloudCatalog, CloudOffer } from "./model";
import { bestPublicVisual } from "../public-visuals.ts";

export const cloudCatalogEnabled = (value: string | undefined) => value === "1";
export const cloudCategories = (catalog: CloudCatalog, kind: CatalogKind) => catalog.categories.filter(c => c.kind === kind);
export function selectCloudOffers(catalog: CloudCatalog, kind: CatalogKind, category: string | undefined, query: string, sort: string, locale: Locale): CloudOffer[] {
  const categoryIds = new Set(cloudCategories(catalog,kind).filter(c => !category || c.slug === category).map(c => c.id));
  const q = query.trim().slice(0,120).toLocaleLowerCase(locale);
  const offers = catalog.offers.filter(o => o.machine.kind === kind && categoryIds.has(o.machine.categoryId) &&
    (!q || [o.machine.title,o.machine.model ?? "",o.code].some(v => v.toLocaleLowerCase(locale).includes(q))));
  return sort === "title" ? offers.sort((a,b) => a.machine.title.localeCompare(b.machine.title,locale) || a.machine.id.localeCompare(b.machine.id)) : offers;
}
export function findCloudOffer(catalog: CloudCatalog, kind: CatalogKind, listingId: string) {
  return catalog.offers.find(o => o.machine.kind === kind && o.machine.id === listingId);
}
type Gallery = (offer: CloudOffer) => Promise<MachineImage[]>;
// Limit per-request concurrency, preserve input order, propagate errors (never mix in drafts/local data).
export async function boundedMap<T,R>(items: readonly T[], map: (item:T) => Promise<R>, limit=6): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 8) throw Error("Invalid catalog concurrency");
  const output: R[] = [];
  for (let i=0;i<items.length;i+=limit) output.push(...await Promise.all(items.slice(i,i+limit).map(map)));
  return output;
}
export function hydrateCloudOffers(offers: readonly CloudOffer[], gallery: Gallery): Promise<Machine[]> {
  return boundedMap(offers,async offer => ({...offer.machine,images:await gallery(offer)}));
}
export async function hydrateCloudCategories(catalog: CloudCatalog, categories: readonly EquipmentCategory[], gallery: Gallery): Promise<EquipmentCategory[]> {
  return boundedMap(categories,async category => {
    // Same-category, same-kind published listing only. Bounded representative search.
    const candidates = catalog.offers.filter(o => o.machine.kind === category.kind && o.machine.categoryId === category.id).slice(0,3);
    for (const offer of candidates) {
      const image = bestPublicVisual(await gallery(offer));
      if (image) return {...category,gallery:[{...image,alt:category.name}]};
    }
    return {...category,gallery:[]};
  });
}

// PERF-02: home sections share one short-lived gallery queue. An offer used as
// both a category cover and a featured card reuses the same in-flight result.
// Nothing is retained between requests; the existing gallery reader remains authoritative.
function homeGalleryReader(gallery: Gallery): Gallery {
  const limit = 6;
  let active = 0;
  const waiting: Array<() => void> = [];
  const reads = new Map<string, Promise<MachineImage[]>>();
  async function schedule(offer: CloudOffer): Promise<MachineImage[]> {
    if (active < limit) active++;
    else await new Promise<void>(resolve => waiting.push(resolve));
    try { return await gallery(offer); }
    finally {
      const next = waiting.shift();
      if (next) next(); // Hand the existing slot directly to the next waiter.
      else active--;
    }
  }
  return offer => {
    const existing = reads.get(offer.machine.id);
    if (existing) return existing;
    const pending = schedule(offer);
    reads.set(offer.machine.id, pending);
    return pending;
  };
}

export async function hydrateCloudHome(catalog: CloudCatalog, locale: Locale, gallery: Gallery) {
  const read = homeGalleryReader(gallery);
  const featured = [...selectCloudOffers(catalog,"sales",undefined,"","",locale).slice(0,4),
    ...selectCloudOffers(catalog,"rentals",undefined,"","",locale).slice(0,4)];
  const [sales, rentals, featuredMachines] = await Promise.all([
    hydrateCloudCategories(catalog, cloudCategories(catalog,"sales"), read),
    hydrateCloudCategories(catalog, cloudCategories(catalog,"rentals"), read),
    hydrateCloudOffers(featured, read),
  ]);
  return { sales, rentals, featuredMachines };
}
