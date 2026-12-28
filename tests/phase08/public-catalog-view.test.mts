import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { parsePublicCatalogView, publicCatalogViewCopy, publicCatalogViews, publicTableSpecifications, publicCatalogViewKey } from "../../src/services/public-catalog-view.ts";
const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("all three modes are accepted; absent or invalid preferences default to cards", () => {
  for (const mode of publicCatalogViews) assert.equal(parsePublicCatalogView(mode), mode);
  for (const invalid of [null, undefined, "", "grid", "TABLE", 1, {}, "__proto__"]) assert.equal(parsePublicCatalogView(invalid), "cards");
  assert.equal(new Set(publicCatalogViews).size, 3);
  assert.equal(publicCatalogViewKey, "staiger-public-catalog-view-v1");
});
test("every view and table label is translated for all four locales", () => {
  assert.deepEqual(Object.keys(publicCatalogViewCopy), ["bg", "en", "el", "sr"]);
  for (const labels of Object.values(publicCatalogViewCopy)) {
    assert.deepEqual(Object.keys(labels), Object.keys(publicCatalogViewCopy.bg));
    assert.ok(Object.values(labels).every(label => label.trim().length > 0));
    assert.equal(new Set(publicCatalogViews.map(mode => labels[mode])).size, 3);
  }
});
test("table filters missing values and preserves zero, units and source ordering", () => {
  const specs = [{ key: "a", label: "A", value: null }, { key: "b", label: "B", value: "  " }, { key: "c", label: "C", value: 0, unit: "h" }, { key: "d", label: "D", value: "16", unit: "m" }];
  assert.deepEqual(publicTableSpecifications(specs), specs.slice(2));
  assert.equal(publicTableSpecifications([]).length, 0);
  assert.equal(specs.length, 4);
});
test("all six existing public catalogue collections share a single view controller", () => {
  const pages = source("src/components/site/pages.tsx");
  assert.match(pages, /<CategoryCollection\s/);
  assert.match(pages, /<MachineCollection\s/);
  assert.doesNotMatch(pages, /<MachineCard\b|<CategoryCard\b/);
  assert.match(pages, /pageOffers\(selectOffers\(snapshot,kind,selected\|\|undefined,q,sort,locale\)\.filter\(o=>matchesCatalogFilters\(offerMachine\(o,locale\),active\)\),param\(query,"page"\)\)/);
  assert.match(pages, /href\(result\.page\+1\)/);
});
test("view control is browser-local, synchronized, accessible and does not navigate or submit filters", () => {
  const control = source("src/components/catalog/public-catalog-view.tsx");
  assert.match(control, /useSyncExternalStore\(subscribe, snapshot, serverSnapshot\)/);
  assert.match(control, /localStorage\.getItem\(publicCatalogViewKey\)/);
  assert.match(control, /localStorage\.setItem\(publicCatalogViewKey, view\)/);
  assert.match(control, /addEventListener\("storage", onStorage\)/);
  assert.match(control, /dispatchEvent\(new Event\(changeEvent\)\)/);
  assert.match(control, /aria-pressed=\{mode === view\}/);
  assert.match(control, /type="button"/);
  assert.doesNotMatch(control, /router\.|location\.|fetch\(/);
});
test("all modes retain shared HF11 media and original catalogue links", () => {
  const collection = source("src/components/catalog/public-catalog-collections.tsx");
  assert.match(collection, /<CategoryCard\b/); assert.match(collection, /<MachineCard\b/);
  assert.match(collection, /<CategoryVisual slug=\{category.slug\} image=\{categoryGallery\(category,locale\)\[0\]\}/);
  const categoryVisual=source("src/components/catalog/category-visual.tsx");
  assert.match(categoryVisual,/shouldUsePublicWatermark\(image,"auto"\)/);
  assert.match(categoryVisual,/\{watermark&&<Watermark\/>\}/);
  assert.match(categoryVisual,/startsWith\("\/api\/public-catalog-media\/"\)/);
  assert.match(collection, /bestPublicVisual\(machine.images\)/);
  assert.match(collection, /<VisualMedia images=\{images\} locale=\{locale\} watermark="auto"/);
  assert.match(collection, /\/rentals\/specifications\/\$\{machine.id\}/);
  assert.match(collection, /\/sales\/\$\{machine.id\}/);
  assert.match(collection, /<table className="public-catalog-table/);
  assert.match(collection, /scope="col"/); assert.match(collection, /scope="row"/);
});
test("HF12 layout CSS is scoped and tables scroll locally on narrow screens", () => {
  const css = source("src/app/globals.css").split("/* HF12 — public catalogue views.")[1]?.split("/* HF13:")[0];
  assert.ok(css);
  assert.match(css, /data-catalog-view=list\]/);
  assert.match(css, /public-catalog-table-scroll\{[^}]*overflow-x:auto/);
  assert.match(css, /@media\(max-width:600px\)/);
  assert.doesNotMatch(css, /\.admin|\.hero-panorama|\.site-header/);
});
