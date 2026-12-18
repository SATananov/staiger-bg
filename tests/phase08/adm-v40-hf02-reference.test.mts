import test from "node:test";
import assert from "node:assert/strict";
import {referenceSuggestions,referenceCountries,referenceRows,referenceKey} from "../../src/lib/admin/customer-reference.ts";
test("priority countries have dialing codes and postal records",()=>{
  assert.equal(referenceCountries.length,249);
  assert.deepEqual(referenceCountries.slice(0,3).map(c=>c.dial),["+359","+30","+381"]);
  for(const c of referenceCountries.slice(0,3))assert.ok(referenceRows(c.code).length>100);
  assert.equal(referenceRows("other").length,0);
});
test("postcode suggestions preserve multiple codes",()=>{
  const counts=new Map<string,Set<string>>();
  for(const [city,,region,postal] of referenceRows("GR")){
    const key=city+"|"+region;
    if(!counts.has(key))counts.set(key,new Set());
    counts.get(key)!.add(postal);
  }
  const [key,codes]=[...counts].find(([,v])=>v.size>1)!;
  const [city,region]=key.split("|");
  assert.deepEqual(referenceSuggestions("GR",city,region,"").postcodes,[...codes].sort());
});
test("search supports accents, transliteration and manual fallback",()=>{
  assert.equal(referenceKey("Αθήνα"),referenceKey("ΑΘΗΝΑ"));
  assert.ok(referenceSuggestions("BG","Ajtos","","").cities.includes("Айтос"));
  assert.equal(referenceSuggestions("RS","Unknown village","","").postcodes.length,0);
});

test("unlisted regions do not hide Greek postal suggestions",()=>{
  const expected=referenceSuggestions("GR","ΑΘΗΝΑ","","").postcodes;
  assert.ok(expected.length>1);
  assert.deepEqual(referenceSuggestions("GR","ΑΘΗΝΑ","ΑΤΤΙΚΗ","").postcodes,expected);
  assert.deepEqual(referenceSuggestions("GR","ΑΘΗΝΑ","ΑΘΗΝΑ","").postcodes,expected);
});

test("Greek postal lookup accepts mixed keyboard lookalikes and common Athens names",()=>{
  const expected=referenceSuggestions("GR","ΑΘΗΝΑ","","").postcodes;
  for(const city of ["AΘHNA","ΑΘΗΝΑ","Athens","Athina"]){
    assert.deepEqual(referenceSuggestions("GR",city,"ΑΤΤΙΚΗ","").postcodes,expected);
  }
  assert.deepEqual(referenceSuggestions("GR","","","").postcodes,[]);
});

test("region menus include Greek and Serbian reference regions",()=>{
  assert.equal(referenceSuggestions("GR","","","").regions.length,13);
  assert.ok(referenceSuggestions("GR","","","").regions.includes("ΑΤΤΙΚΗ"));
  assert.ok(referenceSuggestions("RS","","","").regions.length>=4);
});
