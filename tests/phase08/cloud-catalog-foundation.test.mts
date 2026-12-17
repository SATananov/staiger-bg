import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogTables, projectCloudCatalog, type CatalogRows } from "../../src/services/cloud-catalog/model.ts";
import { createAnonymousCatalogReader, readCloudCatalog } from "../../src/services/cloud-catalog/reader.ts";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const status = { review_status: "approved", publication_status: "published", deleted_at: null };
const config = { url: "https://example.invalid", key: "sb_publishable_test" };
function fixture(): CatalogRows {
  return {
    categories: [{ id: uuid(1), slug: "forklifts", is_active: true, ...status }],
    category_translations: [{ id: uuid(2), category_id: uuid(1), locale: "bg-BG", name: "Мотокари", ...status }],
    machines: [{ id: uuid(3), category_id: uuid(1), model: "Model A", ...status }],
    listings: [{ id: uuid(4), machine_id: uuid(3), kind: "sale", listing_code: "M09-1-S", ...status }],
    machine_translations: [{ id: uuid(5), machine_id: uuid(3), locale: "bg-BG", title: "Машина", ...status }],
    listing_translations: [{ id: uuid(6), listing_id: uuid(4), locale: "bg-BG", title: "Мотокар", ...status }],
    specification_definitions: [{ id: uuid(7), category_id: uuid(1), stable_key: "height", unit_code: "m", is_active: true, sort_order: 1, review_status: "approved" }],
    specification_definition_translations: [{ id: uuid(8), definition_id: uuid(7), locale: "bg-BG", label: "Височина" }],
    machine_specifications: [{ id: uuid(9), machine_id: uuid(3), category_id: uuid(1), definition_id: uuid(7), integer_value: 0, review_status: "approved" }],
  };
}
test("published sale preserves listing identity, approved category and numeric zero", () => {
  const c = projectCloudCatalog(fixture(), "bg");
  assert.equal(c.offers.length, 1); assert.equal(c.offers[0].machine.id, uuid(4));
  assert.equal(c.offers[0].machineId, uuid(3)); assert.equal(c.offers[0].machine.kind, "sales");
  assert.equal(c.categories[0].slug, "forklifts"); assert.equal(c.offers[0].machine.specifications[0].value, 0);
  assert.deepEqual(c.offers[0].machine.images, []); assert.deepEqual(c.offers[0].machine.documents, []);
});
test("draft, unapproved, deleted and inactive parent rows fail closed", () => {
  for (const [table, patch] of [["listings", {publication_status:"draft"}], ["machines", {review_status:"draft"}], ["machines", {deleted_at:"deleted"}], ["categories", {is_active:false}], ["categories", {publication_status:"draft"}], ["listing_translations", {review_status:"draft"}]] as const) {
    const r = fixture(); Object.assign(r[table][0],patch); assert.equal(projectCloudCatalog(r,"bg").offers.length,0);
  }
});
test("missing locale never silently uses Bulgarian; exact English translations work", () => {
  const r = fixture(); assert.deepEqual(projectCloudCatalog(r,"en"),{categories:[],offers:[]});
  r.category_translations.push({...r.category_translations[0],id:uuid(20),locale:"en-GB",name:"Forklifts"});
  r.listing_translations.push({...r.listing_translations[0],id:uuid(21),locale:"en-GB",title:"Forklift"});
  const c=projectCloudCatalog(r,"en"); assert.equal(c.offers[0].machine.title,"Forklift"); assert.equal(c.offers[0].machine.specifications.length,0);
});
test("wrong-category and unapproved specifications do not leak", () => {
  const r=fixture(); r.machine_specifications[0].category_id=uuid(99);
  assert.equal(projectCloudCatalog(r,"bg").offers[0].machine.specifications.length,0);
  r.machine_specifications[0].category_id=uuid(1); r.specification_definitions[0].review_status="draft";
  assert.equal(projectCloudCatalog(r,"bg").offers[0].machine.specifications.length,0);
});
test("ambiguous translations fail closed and sale/rental identities stay distinct", () => {
  const r=fixture(); r.listings.push({...r.listings[0],id:uuid(22),kind:"rental"});
  r.listing_translations.push({...r.listing_translations[0],id:uuid(23),listing_id:uuid(22)});
  assert.deepEqual(projectCloudCatalog(r,"bg").offers.map(o=>o.machine.kind),["sales","rentals"]);
  r.listing_translations.push({...r.listing_translations[0],id:uuid(24)});
  assert.deepEqual(projectCloudCatalog(r,"bg").offers.map(o=>o.machine.kind),["rentals"]);
});
test("reader uses only public credential, GET, explicit fields, no cookies and no cache", async () => {
  const calls: URL[]=[];
  const reader=createAnonymousCatalogReader(config, async (input,init)=>{
    const url=new URL(String(input)); calls.push(url);
    assert.equal(init?.method,"GET"); assert.equal(init?.cache,"no-store"); assert.equal(init?.redirect,"error");
    const h=new Headers(init?.headers); assert.equal(h.get("apikey"),config.key); assert.equal(h.get("authorization"),null); assert.equal(h.get("cookie"),null);
    assert.equal(url.searchParams.get("review_status"),"eq.approved"); assert.equal(url.searchParams.get("publication_status"),"eq.published");
    assert.equal(url.searchParams.get("locale"),"eq.el-GR"); assert.equal(url.searchParams.get("select"),catalogTables.listing_translations.columns);
    return Response.json([]);
  });
  assert.deepEqual(await reader("listing_translations","el"),[]); assert.equal(calls.length,1);
});
test("pagination does not mistake a short server-limited page for completion", async () => {
  const offsets:string[]=[];
  const reader=createAnonymousCatalogReader(config,async input=>{const offset=new URL(String(input)).searchParams.get("offset")!; offsets.push(offset);return Response.json(Number(offset)<2?[{id:uuid(Number(offset)+1)}]:[]);});
  assert.equal((await reader("machines","bg")).length,2); assert.deepEqual(offsets,["0","1","2"]);
});
test("errors and repeated rows fail instead of returning incomplete catalog", async () => {
  await assert.rejects(createAnonymousCatalogReader(config,async()=>new Response(null,{status:403}))("machines","bg"),/403/);
  await assert.rejects(createAnonymousCatalogReader(config,async()=>Response.json([{id:uuid(1)}]))("machines","bg"),/repeated/);
});
test("privileged key, invalid origin and unknown table rejected", async () => {
  assert.throws(()=>createAnonymousCatalogReader({...config,key:"sb_secret_test"}),/anonymous/);
  const token=(role:string)=>`e30.${Buffer.from(JSON.stringify({role})).toString("base64url")}.sig`;
  assert.throws(()=>createAnonymousCatalogReader({...config,key:token("service_role")}),/anonymous/);
  assert.throws(()=>createAnonymousCatalogReader({...config,url:"http://example.invalid"}),/origin/);
  const read=createAnonymousCatalogReader(config,async()=>{throw Error("unexpected fetch")});
  await assert.rejects(read("media_assets" as never,"bg"),/scope/);
  const anon=createAnonymousCatalogReader({...config,key:token("anon")},async(_input,init)=>{assert.equal(new Headers(init?.headers).get("authorization"),`Bearer ${token("anon")}`);return Response.json([]);});
  await anon("machines","bg");
});
test("all nine permitted relations project an empty catalog when all content is draft", async () => {
  const tables=new Set<string>(); const read=createAnonymousCatalogReader(config,async input=>{tables.add(new URL(String(input)).pathname.split("/").at(-1)!);return Response.json([]);});
  assert.deepEqual(await readCloudCatalog(read,"sr"),{categories:[],offers:[]}); assert.deepEqual([...tables].sort(),Object.keys(catalogTables).sort());
});

test("approved boolean values display Yes and No in every locale, with no units", () => {
  for (const [locale, language, yes, no] of [["bg","bg-BG","Да","Не"],["en","en-GB","Yes","No"],["el","el-GR","Ναι","Όχι"],["sr","sr-Latn-RS","Da","Ne"]] as const) {
    const r=fixture();
    for (const table of ["category_translations","listing_translations","machine_translations","specification_definition_translations"] as const) r[table][0].locale=language;
    Object.assign(r.machine_specifications[0],{integer_value:null,decimal_value:null,boolean_value:true});
    let specs=projectCloudCatalog(r,locale).offers[0].machine.specifications;
    assert.equal(specs[0].value,yes); assert.equal(specs[0].unit,null);
    r.machine_specifications[0].boolean_value=false;
    specs=projectCloudCatalog(r,locale).offers[0].machine.specifications;
    assert.equal(specs[0].value,no); assert.equal(specs[0].unit,null);
    r.machine_specifications[0].review_status="draft";
    assert.equal(projectCloudCatalog(r,locale).offers[0].machine.specifications.length,0);
  }
});
