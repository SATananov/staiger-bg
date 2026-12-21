import { firstPageTotal, readRemainingSpecPages } from "./parallel-spec-pages.ts";
import { isLastPostgrestPage } from "./postgrest-pagination.ts";
import type { Locale } from "../../config/locales";
import type { CatalogKind, EquipmentCategory } from "../../types/equipment";
import { catalogTables, cloudLocales, projectCloudCatalog, type CatalogRows, type CatalogTable, type Row } from "./model.ts";

type Fetcher = typeof fetch;
const PAGE = 200;
const MAX_ROWS = 20000;
const localizedTables = new Set<CatalogTable>(["category_translations", "machine_translations", "listing_translations", "specification_definition_translations"]);
// This accepts only the new publishable key format, or a legacy JWT explicitly marked anon.
// This check is a guard against accidental privileged credentials, not JWT signature verification.
function anonymousHeaders(key: string): Record<string, string> {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return { apikey: key };
  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    try {
      const payload = JSON.parse(atob(key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
      if (payload.role === "anon") return { apikey: key, Authorization: `Bearer ${key}` };
    } catch { /* reject malformed credentials */ }
  }
  throw Error("Cloud catalog requires an anonymous public credential");
}
export function createAnonymousCatalogReader(config: { url: string; key: string }, fetcher: Fetcher = fetch) {
  const origin = new URL(config.url);
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw Error("Invalid cloud catalog origin");
  const headers = anonymousHeaders(config.key);
  return async function read(table: CatalogTable, locale: Locale): Promise<Row[]> {
    const contract = catalogTables[table];
    if (!contract || !Object.hasOwn(catalogTables, table) || !Object.hasOwn(cloudLocales, locale)) throw Error("Invalid catalog read scope");
    const query = new URLSearchParams({ select: contract.columns, ...contract.filters, order: "id.asc" });
    if (localizedTables.has(table)) query.set("locale", `eq.${cloudLocales[locale]}`);
    const result: Row[] = [];
    const seen = new Set<string>();
    const readPage = async (offset: number) => {
      const params = new URLSearchParams(query);
      params.set("offset", String(offset)); params.set("limit", String(PAGE));
      const url = new URL(`/rest/v1/${table}?${params}`, origin);
      const response = await fetcher(url, { method: "GET", headers: { ...headers, Accept: "application/json", Prefer: "count=exact" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw Error(`Cloud catalog read failed: ${table} (${response.status})`);
      const page: unknown = await response.json();
      if (!Array.isArray(page) || page.length > PAGE) throw Error(`Invalid cloud catalog response: ${table}`);
      return {page, range: response.headers.get("content-range")};
    };
    const append = (page: unknown[]) => {
      for (const row of page as Row[]) {
        if (!row || typeof row !== "object" || Array.isArray(row) || typeof row.id !== "string" || seen.has(row.id)) throw Error(`Invalid or repeated cloud catalog row: ${table}`);
        seen.add(row.id); result.push(row);
      }
    };
    for (let offset = 0; offset < MAX_ROWS; ) {
      const {page, range} = await readPage(offset);
      if (!page.length) return result;
      append(page);
      if (isLastPostgrestPage(range, offset, page.length)) return result;
      offset += page.length;
      // Only specifications use parallel pages. A consistent exact range is
      // required; otherwise continue with the existing sequential reader.
      if (table === "machine_specifications" && offset === page.length) {
        const total = firstPageTotal(range, page.length, MAX_ROWS);
        if (total !== null && total > offset) {
          const remaining = await readRemainingSpecPages(total, offset, readPage);
          if (remaining !== null) {
            for (const part of remaining) append(part);
            return result;
          }
        }
      }
    }
    throw Error(`Cloud catalog row limit reached: ${table}`);
  };
}
export async function readCloudCatalog(read: ReturnType<typeof createAnonymousCatalogReader>, locale: Locale) {
  const tables = Object.keys(catalogTables) as CatalogTable[];
  const entries = await Promise.all(tables.map(async table => [table, await read(table, locale)] as const));
  return projectCloudCatalog(Object.fromEntries(entries) as CatalogRows, locale);
}

// PERF-01: navigation has the same publication and locale eligibility as the full
// catalog, but does not need machine descriptions or specification relations.
export type CloudNavigation = Record<CatalogKind, Pick<EquipmentCategory, "id" | "slug" | "name">[]>;
export async function readCloudNavigation(read: ReturnType<typeof createAnonymousCatalogReader>, locale: Locale): Promise<CloudNavigation> {
  const [categories, category_translations, machines, listings, listing_translations] = await Promise.all([
    read("categories", locale), read("category_translations", locale), read("machines", locale),
    read("listings", locale), read("listing_translations", locale),
  ]);
  // Reuse the canonical projector, including its ambiguity and approval checks.
  // Omitted relations affect offer details only; they cannot change category eligibility.
  const catalog = projectCloudCatalog({ categories, category_translations, machines, listings, listing_translations,
    machine_translations: [], specification_definitions: [], specification_definition_translations: [], machine_specifications: [],
  }, locale);
  const pick = (kind: CatalogKind) => catalog.categories.filter(category => category.kind === kind)
    .map(({ id, slug, name }) => ({ id, slug, name }));
  return { sales: pick("sales"), rentals: pick("rentals") };
}

// Stable SQL RPC: GET only, anonymous credentials, no cookies or cached signed URLs.
export function createAnonymousGalleryReader(config: {url:string; key:string}, fetcher: Fetcher=fetch) {
  const origin=new URL(config.url);
  if(origin.protocol!=="https:" || origin.username || origin.password || origin.pathname!=="/" || origin.search || origin.hash) throw Error("Invalid gallery origin");
  const headers=anonymousHeaders(config.key);
  return async (listingId:string):Promise<unknown> => {
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(listingId)) throw Error("Invalid gallery listing");
    const query=new URLSearchParams({p_listing_id:listingId,order:"is_main.desc.nullslast,sort_order.asc,link_id.asc",limit:"200"});
    const rows: unknown[]=[];
    for (;;) {
      query.set("offset",String(rows.length));
      const response=await fetcher(new URL(`/rest/v1/rpc/hf15_catalog_gallery?${query}`,origin),{method:"GET",headers:{...headers,Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
      if(!response.ok) throw Error(`Cloud gallery read failed (${response.status})`);
      const page:unknown=await response.json();
      if(!Array.isArray(page)||page.length>200||rows.length+page.length>1000) throw Error("Cloud gallery response limit or shape invalid");
      if(!page.length) return rows;
      rows.push(...page);
    }
  };
}
