import {test} from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type {EquipmentCategory,Machine,MachineSpecification} from "../../src/types/equipment.ts";
import {buildCatalogFacets,facetsFor,catalogNumber,parseCatalogFilters,matchesCatalogFilters,appendCatalogFilters,technicalParam,orderCatalogCategories,catalogCategoryCounts} from "../../src/services/catalog-smart-filters.ts";
import {pageOffers,selectOffers,offerMachine,type LegacySnapshot} from "../../src/services/legacy-catalog/model.ts";
const crane:EquipmentCategory={id:"crane",slug:"mobile-cranes",kind:"sales",name:"Cranes"};
const lift:EquipmentCategory={id:"lift",slug:"scissor-lifts",kind:"sales",name:"Lifts"};
const rented:EquipmentCategory={...lift,kind:"rentals"};
const capacity=(value:number|string|null,unit="kg"):MachineSpecification=>({key:"load_capacity",label:"Capacity",value,unit});
const height=(value:number|string|null,unit="m"):MachineSpecification=>({key:"working_height",label:"Height",value,unit});
const drive=(value:string):MachineSpecification=>({key:"4x4",label:"4x4",value});
const machine=(id:string,category:EquipmentCategory,specifications:MachineSpecification[]):Machine=>({id,slug:id,title:id,kind:category.kind,categoryId:category.id,specifications,images:[],documents:[]});
const items=[machine("a",lift,[height(10),capacity(400),drive("Yes")]),machine("b",lift,[height("15,5"),capacity(200),drive("No")]),machine("c",lift,[height(null),capacity(500)]),machine("d",lift,[height(1600,"cm"),capacity(600)]),machine("e",crane,[height(28),capacity(5000)]),machine("f",rented,[height(70),capacity(1000)]),machine("duplicate",lift,[height(10),height(35)])];
const index=buildCatalogFacets([crane,lift],items,"en");
const facets=facetsFor(index,lift.slug);
const h=facets.find(f=>f.key==="working_height"&&f.unit==="m")!;
const c=facets.find(f=>f.key==="load_capacity")!;
const d=facets.find(f=>f.key==="4x4")!;
test("facets are category and kind scoped; units and missing values stay separate",()=>{
  assert.equal(h.kind,"number"); assert.equal(h.count,2);
  assert.deepEqual(h.kind==="number"&&[h.low,h.high],[10,15.5]);
  assert.ok(facets.some(f=>f.key==="working_height"&&f.unit==="cm"));
  assert.equal(c.count,4);
  assert.equal(d.kind,"choice");
  assert.deepEqual(d.kind==="choice"&&d.choices,["No","Yes"]);
  assert.equal(facetsFor(index,"constructor").length,0);
  assert.deepEqual(facetsFor(index,"").length,0);
});
test("numeric range, choices, missing and duplicate values; bounds are inclusive",()=>{
  const active=parseCatalogFilters({[technicalParam(h,"min")]:"10",[technicalParam(h,"max")]:"15.5",[technicalParam(c,"min")]:"300",[technicalParam(d,"choice")]:"Yes"},facets);
  assert.equal(active.length,3);
  assert.deepEqual(items.filter(m=>m.kind==="sales"&&m.categoryId===lift.id&&matchesCatalogFilters(m,active)).map(m=>m.id),["a"]);
  assert.equal(matchesCatalogFilters(items[2],active),false);
  assert.equal(matchesCatalogFilters(items[3],active),false);
  assert.equal(matchesCatalogFilters(items[6],active),false);
  assert.equal(matchesCatalogFilters(items[0],[]),true);
});
test("invalid or reversed bounds and invalid choices fail closed; foreign fields ignored",()=>{
  for(const query of [{[technicalParam(h,"min")]:"15",[technicalParam(h,"max")]:"10"},{[technicalParam(h,"min")]:["12","13"]},{[technicalParam(h,"max")]:"junk"},{[technicalParam(d,"choice")]:"unknown"}]){
    const active=parseCatalogFilters(query,facets);
    assert.ok(active.some(a=>a.invalid));
    assert.equal(matchesCatalogFilters(items[0],active),false);
  }
  assert.deepEqual(parseCatalogFilters({tech_min_foreign:"100"},facets),[]);
  for(const v of ["1,000.5","2-4","15 m","","Infinity","1e4",null,true,NaN]) assert.equal(catalogNumber(v),undefined);
  assert.equal(catalogNumber("12,5"),12.5);
  assert.equal(catalogNumber("-1.5"),-1.5);
});
test("pagination round-trip keeps valid numeric and choice filters",()=>{
  const active=parseCatalogFilters({[technicalParam(h,"min")]:"10",[technicalParam(d,"choice")]:"Yes"},facets);
  const params=appendCatalogFilters(new URLSearchParams("category=scissor-lifts&page=2"),active);
  const restored=parseCatalogFilters(Object.fromEntries(new URLSearchParams(params.toString())),facets);
  assert.deepEqual(restored,active);
  const many=Array.from({length:30},(_,i)=>machine(String(i),lift,[height(i+1)]));
  const result=pageOffers(many.filter(m=>matchesCatalogFilters(m,active.filter(a=>a.facet.id===h.id))),"2",10);
  assert.equal(result.total,21); assert.equal(result.items.length,10);
});
test("category order and counts preserve identities, do not mix sales and rentals",()=>{
  const car:EquipmentCategory={id:"car",slug:"cars-and-suvs",name:"Cars",kind:"sales"};
  assert.deepEqual(orderCatalogCategories([car,lift,crane]).map(c=>c.slug),[crane.slug,lift.slug,car.slug]);
  assert.deepEqual(catalogCategoryCounts([lift,crane],items),{[lift.slug]:5,[crane.slug]:1});
});
test("legacy fixture builds actual localized facets and does not invent data",()=>{
  const data=JSON.parse(readFileSync(new URL("./i18n-catalog-fixture.json",import.meta.url),"utf8")) as Pick<LegacySnapshot,"categories"|"offers">;
  // The checked-in fixture uses per-offer row indexes, not definition IDs.
  // Restore category-scoped definition identity from the exact source label.
  const snapshot={...data,offers:data.offers.map(o=>({...o,id:o.code,images:[],specifications:o.specifications.map(s=>({...s,key:s.label}))})),schema:1,mode:"local-legacy-preview",createdAt:"fixture"} satisfies LegacySnapshot;
  const categories:EquipmentCategory[]=data.categories.map(c=>({id:c.slug,slug:c.slug,kind:"rentals",name:c.name}));
  for(const locale of ["bg","en","el","sr"] as const){
    const offers=selectOffers(snapshot,"rentals",undefined,"","",locale);
    const machines=offers.map(o=>offerMachine(o,locale));
    const facets=buildCatalogFacets(categories,machines,locale);
    assert.ok(Object.values(facets).some(fs=>fs.length>0));
    for(const category of categories) {
      for(const facet of facetsFor(facets,category.slug)) {
        const exists=machines.some(m=>m.categoryId===category.id&&m.specifications.some(s=>s.key===facet.key&&(s.unit??"").trim()===facet.unit));
        assert.ok(exists);
      }
    }
  }
});
test("both real data paths filter before pagination and keep the query",()=>{
  for(const name of ["src/components/catalog/cloud-catalog-grid.tsx","src/components/site/pages.tsx"]){
    const source=readFileSync(new URL("../../"+name,import.meta.url),"utf8");
    assert.match(source,/pageOffers\(select(?:CloudOffers|Offers)\([^\n]*?\.filter\([^\n]*?matchesCatalogFilters/);
    assert.match(source,/appendCatalogFilters\(p,active\)/);
    assert.match(source,/fixedCategory/);
  }
  const form=readFileSync(new URL("../../src/components/catalog/catalog-smart-search.tsx",import.meta.url),"utf8");
  assert.match(form,/method="get"/);
  assert.match(form,/technicalParam\(facet,"min"\)/);
  assert.match(form,/technicalParam\(facet,"max"\)/);
  assert.match(form,/onChange=\{event=>setCategory/);
});
