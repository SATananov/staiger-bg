import {test} from "node:test";
import assert from "node:assert/strict";
import {buildCatalogFacets, facetsFor, parseCatalogFilters, technicalParam} from "../../src/services/catalog-smart-filters.ts";
import type {EquipmentCategory} from "../../src/types/equipment.ts";

const category={id:"category-a",slug:"telehandlers",kind:"rentals"} as EquipmentCategory;
test("approved numeric definitions provide inputs without invented ranges",()=>{
  const index=buildCatalogFacets([category],[],"bg",[
    {categoryId:"category-a",key:"load_capacity",label:"Товароподемност",unit:"kg"},
    {categoryId:"other",key:"height",label:"Височина",unit:"m"},
    {categoryId:"category-a",key:"color",label:"Цвят",unit:""}
  ]);
  const facets=facetsFor(index,"telehandlers");
  assert.equal(facets.length,1);
  const facet=facets[0];
  assert.equal(facet.kind,"number");
  if(facet.kind!=="number")throw Error("Expected numeric facet");
  assert.equal(facet.low,null);assert.equal(facet.high,null);
  assert.equal(parseCatalogFilters({[technicalParam(facet,"min")]:"1000"},facets)[0].min,1000);
});
test("recorded values retain their actual range",()=>{
  const machines=[{categoryId:"category-a",kind:"rentals" as const,specifications:[{key:"load_capacity",label:"Товароподемност",unit:"kg",value:2500}]}];
  const facets=facetsFor(buildCatalogFacets([category],machines,"bg",[{categoryId:"category-a",key:"load_capacity",label:"Товароподемност",unit:"kg"}]),"telehandlers");
  assert.equal(facets.length,1);
  assert.equal(facets[0].kind,"number");
  if(facets[0].kind==="number"){assert.equal(facets[0].low,2500);assert.equal(facets[0].high,2500);}
});
