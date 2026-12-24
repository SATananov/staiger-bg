import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogTables, cloudLocales, projectCloudCatalog, type CatalogRows, type CatalogTable } from "../../src/services/cloud-catalog/model.ts";
import { createAnonymousCatalogReader, readCloudNavigation } from "../../src/services/cloud-catalog/reader.ts";
import type { Locale } from "../../src/config/locales.ts";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const status = { review_status: "approved", publication_status: "published", deleted_at: null };
const config = { url: "https://example.invalid", key: "sb_publishable_test" };
const locales = Object.keys(cloudLocales) as Locale[];
const navTables = ["categories", "category_translations", "machines", "listings", "listing_translations"];
function fixture(locale: Locale): CatalogRows {
  const lang = cloudLocales[locale];
  return {
    categories: [
      { id: uuid(1), slug: "lift", sort_order: 2, is_active: true, ...status },
      { id: uuid(2), slug: "forklift", sort_order: 1, is_active: true, ...status },
      { id: uuid(3), slug: "unlisted", is_active: true, ...status },
    ],
    category_translations: [1,2,3].map(n => ({ id: uuid(n+10), category_id: uuid(n), locale: lang, name: `${locale}-category-${n}`, ...status })),
    machines: [
      { id: uuid(21), category_id: uuid(1), ...status },
      { id: uuid(22), category_id: uuid(2), ...status },
    ],
    listings: [
      { id: uuid(31), machine_id: uuid(21), kind: "sale", ...status },
      { id: uuid(32), machine_id: uuid(21), kind: "rental", ...status },
      { id: uuid(33), machine_id: uuid(22), kind: "sale", ...status },
    ],
    listing_translations: [31,32,33].map(n => ({ id: uuid(n+10), listing_id: uuid(n), locale: lang, title: `${locale}-listing-${n}`, ...status })),
    machine_translations: [{ id: uuid(60), machine_id: uuid(21), locale: lang, title: "Optional title", description: "Optional description", ...status }],
    specification_definitions: [{ id: uuid(61), category_id: uuid(1), stable_key: "height", review_status: "approved", is_active: true }],
    specification_definition_translations: [{ id: uuid(62), definition_id: uuid(61), locale: lang, label: "Height" }],
    machine_specifications: [{ id: uuid(63), machine_id: uuid(21), category_id: uuid(1), definition_id: uuid(61), integer_value: 5, review_status: "approved" }],
  };
}
function expected(rows: CatalogRows, locale: Locale) {
  const { categories } = projectCloudCatalog(rows, locale);
  const pick = (kind: "sales" | "rentals") => categories.filter(c => c.kind === kind).map(({ id, slug, name }) => ({ id, slug, name }));
  return { sales: pick("sales"), rentals: pick("rentals") };
}
test("PERF-01 navigation reads exactly 5 canonical relations and matches full catalog in every locale", async () => {
  for (const locale of locales) {
    const rows = fixture(locale), calls: CatalogTable[] = [];
    const nav = await readCloudNavigation(async (table, language) => {
      calls.push(table); assert.equal(language, locale); return rows[table];
    }, locale);
    assert.deepEqual(calls, navTables);
    assert.deepEqual(nav, expected(rows, locale));
    assert.deepEqual(nav.sales.map(c => c.slug), ["forklift", "lift"]);
    assert.deepEqual(nav.rentals.map(c => c.slug), ["lift"]);
    assert.deepEqual(Object.keys(nav.sales[0]).sort(), ["id", "name", "slug"]);
  }
});
test("PERF-01 eligibility preserves draft, deleted, inactive, wrong locale, malformed and ambiguous rejection", async () => {
  const alterations: ((rows: CatalogRows) => void)[] = [
    r => { r.categories[0].is_active = false; },
    r => { r.categories[0].publication_status = "draft"; },
    r => { r.categories[0].slug = "Invalid slug!"; },
    r => { r.category_translations[0].locale = "en-GB"; },
    r => { r.category_translations.push({ ...r.category_translations[0], id: uuid(80) }); },
    r => { r.machines[0].deleted_at = "deleted"; },
    r => { r.machines[0].review_status = "draft"; },
    r => { r.listings[0].publication_status = "draft"; },
    r => { r.listings[1].kind = "other"; },
    r => { r.listing_translations[0].title = " "; },
    r => { r.listing_translations[1].review_status = "draft"; },
    r => { r.listing_translations.push({ ...r.listing_translations[0], id: uuid(81) }); },
  ];
  for (const alter of alterations) {
    const rows = fixture("bg"); alter(rows);
    assert.deepEqual(await readCloudNavigation(async table => rows[table], "bg"), expected(rows, "bg"));
  }
});
test("PERF-01 empty published dataset produces empty menus, and errors propagate", async () => {
  assert.deepEqual(await readCloudNavigation(async () => [], "bg"), { sales: [], rentals: [] });
  await assert.rejects(readCloudNavigation(async table => {
    if (table === "listing_translations") throw Error("unavailable"); return [];
  }, "bg"), /unavailable/);
});
test("PERF-01 live reader contract remains anonymous, uncached, paginated and scoped", async () => {
  const rows = fixture("sr"), calls = new Map<string, number>();
  const read = createAnonymousCatalogReader(config, async (input, init) => {
    const url = new URL(String(input)), table = url.pathname.split("/").at(-1) as CatalogTable;
    assert.ok(navTables.includes(table));
    assert.equal(url.searchParams.get("select"), catalogTables[table].columns);
    assert.equal(init?.cache, "no-store"); assert.equal(init?.method, "GET"); assert.equal(init?.redirect, "error");
    const headers = new Headers(init?.headers); assert.equal(headers.get("apikey"), config.key); assert.equal(headers.get("cookie"), null);
    if (table.endsWith("_translations")) assert.equal(url.searchParams.get("locale"), `eq.${cloudLocales.sr}`);
    calls.set(table, (calls.get(table) ?? 0) + 1);
    const offset = Number(url.searchParams.get("offset"));
    return Response.json(rows[table].slice(offset, offset+1));
  });
  assert.deepEqual(await readCloudNavigation(read, "sr"), expected(rows, "sr"));
  assert.deepEqual([...calls.keys()].sort(), [...navTables].sort());
  for (const table of navTables as CatalogTable[]) assert.equal(calls.get(table), rows[table].length+1);
});
test("PERF-01 layout uses navigation only; full catalog and navigation share request-scoped table reader", () => {
  const shell = readFileSync("src/components/site/site-shell.tsx", "utf8");
  const server = readFileSync("src/services/cloud-catalog/server.ts", "utf8");
  const ui = readFileSync("src/services/cloud-catalog/ui-server.ts", "utf8");
  assert.match(shell, /readEnabledCloudNavigation\(locale\)/);
  assert.doesNotMatch(shell, /readEnabledCloudCatalog|readCloudOfferGallery/);
  assert.match(server, /const readCatalogTable = cache\(async/);
  assert.match(server, /readCloudCatalog\(readCatalogTable, locale\)/);
  assert.match(server, /readCloudNavigation\(readCatalogTable, locale\)/);
  assert.match(ui, /readEnabledCloudNavigation = cache\(async \(locale:Locale\) => \{\s*if \(!isCloudCatalogEnabled\(\)\) return null;\s*await connection\(\);\s*return loadCloudPublicNavigation\(locale\)/);
  assert.match(shell, /snapshot=cloud\?null:await readLegacyCatalog\(\)/);
});
