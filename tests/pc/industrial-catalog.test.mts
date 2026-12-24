import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolveCatalogCategoryImage, catalogVisualCopy } from "../../src/services/industrial-catalog.ts";
import type { MachineImage } from "../../src/types/equipment.ts";

const source = (path: string) => readFileSync(new URL("../../"+path, import.meta.url), "utf8");

test("catalog roots use the existing official brand placeholder", () => {
  assert.ok(existsSync(new URL("../../public/images/brand/logo-master.svg",import.meta.url)));
  assert.match(source("src/components/shared/visuals.tsx"),/function BrandPlaceholder[^]*?logo-master\.svg/);
  const component=source("src/components/catalog/category-visual.tsx");
  assert.match(component,/if \(!image\) return <BrandPlaceholder\/>/);
  assert.match(component,/onError=\{\(\)=>setFailed/);
  for(const locale of ["bg","en","el","sr"] as const) {
    assert.ok(catalogVisualCopy[locale].listings);
    assert.ok(catalogVisualCopy[locale].reset);
  }
});

test("published cloud/legacy media wins; demo, missing and failed media use the logo", () => {
  const primary: MachineImage={src:"/api/public-catalog-media/approved",alt:"Real",variant:"studio"};
  const legacy: MachineImage={src:"/api/legacy-catalog-image/approved",alt:"Real",variant:"legacy"};
  const demo: MachineImage={src:"/images/demo/categories/cranes-v2.webp",alt:"Editorial",demo:true};
  const before=JSON.stringify([primary,legacy,demo]);
  for (const image of [primary,legacy]) {
    assert.equal(resolveCatalogCategoryImage(image,[],true),image);
    assert.equal(resolveCatalogCategoryImage(image,[image.src],true),undefined);
  }
  assert.equal(resolveCatalogCategoryImage(demo,[],true),undefined);
  assert.equal(resolveCatalogCategoryImage({...demo,demo:false},[],true),undefined);
  assert.equal(resolveCatalogCategoryImage({...legacy,demo:true},[],true),undefined);
  assert.equal(resolveCatalogCategoryImage(undefined,[],true),undefined);
  assert.equal(resolveCatalogCategoryImage({...primary,src:""},[],true),undefined);
  assert.equal(resolveCatalogCategoryImage(demo,[],false),demo);
  assert.equal(JSON.stringify([primary,legacy,demo]),before);
});

test("catalog-only behavior in cards, rows and table; no changes to offers or homepage", () => {
  const pages=source("src/components/site/pages.tsx");
  const home=pages.split("async function HomePageContent(")[1].split("async function CatalogPageContent(")[0];
  const root=pages.split("async function CatalogPageContent(")[1].split("export async function CategoryPage(")[0];
  assert.doesNotMatch(home,/\bcatalogOnly\s*\/>/);
  assert.equal((root.match(/\bcatalogOnly\s*\/>/g)??[]).length,2);
  assert.match(root,/cloudCoverCandidates\(cloud,cats\)/);
  assert.match(root,/getDictionary\(locale\).labels.noInventory/);
  const collection=source("src/components/catalog/public-catalog-collections.tsx");
  const machines=collection.split("export function MachineCollection(")[1];
  assert.doesNotMatch(machines,/catalogOnly/);
  assert.equal((collection.match(/catalogOnly=\{catalogOnly\}/g)??[]).length,2);
  assert.match(source("src/components/shared/ui.tsx"),/<CategoryVisual[^>]*catalogOnly=\{catalogOnly\}/);
  const deferred=source("src/components/catalog/deferred-cloud-collection.tsx");
  assert.match(deferred,/<CategoryCollection[^>]*catalogOnly=\{catalogOnly\}/);
  assert.match(deferred,/image\?\{\.\.\.c,gallery:/);
  assert.doesNotMatch(source("src/services/industrial-catalog.ts"),/homeEditorialCover|catalogCategoryIllustration/);
});

test("native search and links survive, all three modes remain, reduced motion honored", () => {
  const landing=source("src/components/catalog/catalog-landing.tsx");
  const search=source("src/components/catalog/catalog-smart-search.tsx");
  assert.match(search,/method="get"/);
  for(const name of ["q","category","sort"]) assert.match(search,new RegExp('name="'+name+'"'));
  assert.match(landing,/href="#catalog-offers"/);
  assert.match(landing,/id="catalog-offers"/);
  assert.match(search,/hasFilters&&<Link/);
  const css=source("src/components/catalog/catalog-landing.module.css");
  assert.match(css,/data-catalog-view=cards/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/@media\(max-width:700px\)/);
});
