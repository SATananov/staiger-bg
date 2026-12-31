import test from "node:test";
import assert from "node:assert/strict";
import { catalogImages, resolveCatalogCategoryImage, catalogVisualCopy } from "../src/services/industrial-catalog.ts";
import { catalogHasFilters, showCatalogPagination } from "../src/services/catalog-result-state.ts";

const photo = {src:"/api/public-catalog-media/approved",alt:"Machine",variant:"studio"};
const demo = {src:"/images/demo/machine.webp",alt:"Demo"};
test("catalog uses published photos and falls back for missing, demo or failed images", () => {
  assert.deepEqual(catalogImages([demo,photo]),[photo]);
  assert.deepEqual(catalogImages([]),[]);
  assert.deepEqual(catalogImages([photo],true),[]);
  assert.equal(resolveCatalogCategoryImage(photo,[photo.src],true),undefined);
  assert.equal(resolveCatalogCategoryImage(demo,[],true),undefined);
  assert.equal(resolveCatalogCategoryImage(photo,[],true),photo);
});
test("empty catalog differs from filtered results including fixed categories", () => {
  assert.equal(catalogHasFilters({},false,0),false);
  assert.equal(catalogHasFilters({q:"   ",sort:"title"},false,0),false);
  assert.equal(catalogHasFilters({q:"lift"},false,0),true);
  assert.equal(catalogHasFilters({category:"lift"},false,0),true);
  assert.equal(catalogHasFilters({category:"lift"},true,0),false);
  assert.equal(catalogHasFilters({},true,1),true);
  assert.equal(catalogHasFilters({},true,0,"available"),true);
});
test("pagination is only shown for multiple pages and all locales have reset labels", () => {
  for (const n of [0,1]) assert.equal(showCatalogPagination(n),false);
  assert.equal(showCatalogPagination(2),true);
  for (const locale of ["bg","en","el","sr"]) assert.ok(catalogVisualCopy[locale].reset);
});
