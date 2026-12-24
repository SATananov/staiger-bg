import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import type {Machine,MachineSpecification} from "../../src/types/equipment.ts";
import {equipmentItem,parseEquipmentSelection,toggleEquipment,comparisonRows,selectionKey,equipmentPath,compareLimit,favoriteLimit} from "../../src/services/equipment-selection.ts";
import {equipmentCopy} from "../../src/services/equipment-selection-copy.ts";
const machine=(id:string,kind:Machine["kind"]="rentals",categoryId="scissor",specifications:MachineSpecification[]=[]):Machine=>({id,slug:id,title:"Machine "+id,kind,categoryId,specifications,images:[],documents:[]});
const item=(id:string,kind:Machine["kind"]="rentals",categoryId="scissor",specifications:MachineSpecification[]=[])=>equipmentItem(machine(id,kind,categoryId,specifications))!;
const spec=(key:string,value:MachineSpecification["value"],unit?:string):MachineSpecification=>({key,label:key,value,unit});
const empty=()=>parseEquipmentSelection(null);
test("compare allows up to four same-category and same-offer-type machines; removal always works",()=>{
 let state=empty();
 for(const id of ["a","b","c","d"]){const next=toggleEquipment(state,"compare",item(id));assert.equal(next.result,"added");state=next.state;}
 assert.equal(state.compare.length,compareLimit);
 assert.equal(toggleEquipment(state,"compare",item("e")).result,"full");
 assert.equal(toggleEquipment(state,"compare",item("sale","sales")).result,"scope");
 assert.equal(toggleEquipment(state,"compare",item("crane","rentals","crane")).result,"scope");
 const removed=toggleEquipment(state,"compare",item("a"));assert.equal(removed.result,"removed");assert.equal(removed.state.compare.length,3);assert.equal(state.compare.length,4);
});
test("favorites are independent across kinds, categories, and identity; bounded without replacing prior selections",()=>{
 let state=empty();
 for(let i=0;i<favoriteLimit;i++) state=toggleEquipment(state,"favorites",item("n"+i,i%2?"sales":"rentals",i%3?"crane":"scissor")).state;
 assert.equal(state.favorites.length,favoriteLimit);assert.equal(state.compare.length,0);
 assert.equal(toggleEquipment(state,"favorites",item("extra")).result,"full");
 assert.equal(toggleEquipment(state,"favorites",item("n0")).result,"removed");
});
test("persisted data round-trips, locale keys remain distinct, invalid JSON and tampered scope are safe",()=>{
 const a=item("a"),b=item("b"),c=item("c","sales"),d=item("d","rentals","other");
 assert.deepEqual(parseEquipmentSelection("broken"),empty());
 assert.deepEqual(parseEquipmentSelection(JSON.stringify({favorites:[a,a,c,{...a,id:"../x"}],compare:[a,b,c,d]})),{favorites:[a,c],compare:[a,b]});
 assert.equal(new Set((["bg","en","el","sr"] as const).map(locale=>selectionKey(locale))).size,4);
 assert.equal(equipmentPath(a),"/rentals/specifications/a");assert.equal(equipmentPath(c),"/sales/c");
});
test("comparison preserves zero and separates units, reports missing versus known, excludes entirely missing rows",()=>{
 const a=item("a","rentals","scissor",[spec("height",10,"m"),spec("load",0,"kg"),spec("missing",null),spec("same","Да"),spec("extra",5)]);
 const b=item("b","rentals","scissor",[spec("height",1000,"cm"),spec("load",0,"kg"),spec("missing",""),spec("same","Да")]);
 const rows=comparisonRows([a,b]);
 assert.deepEqual(rows.filter(r=>r.label==="height").map(r=>[r.unit,r.values]),[["m",[10,null]],["cm",[null,1000]]]);
 assert.deepEqual(rows.find(r=>r.label==="load")?.values,[0,0]);
 assert.deepEqual(comparisonRows([a,b],true).map(r=>r.label),["height","extra","height"]);
 assert.equal(rows.some(r=>r.label==="missing"),false);
});
test("duplicate conflicting values are unknown, not an arbitrary number; equivalent representations remain equal",()=>{
 const a=item("a","rentals","scissor",[spec("load",100,"kg"),spec("load",200,"kg"),spec("height",4,"m")]);
 const b=item("b","rentals","scissor",[spec("load",100,"kg"),spec("height","4","m")]);
 assert.deepEqual(comparisonRows([a,b],true).map(r=>r.values),[[null,100]]);
});
test("only listing-bound approved media are stored; untrusted URLs, demo and missing images fall back to logo",()=>{
 const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",asset="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",src="/api/public-catalog-media/"+id+"/"+asset;
 const real={...machine(id),images:[{src,alt:"actual",variant:"studio" as const}]};
 assert.equal(equipmentItem(real)?.image?.src,src);
 assert.equal(equipmentItem({...real,isDemonstration:true}),null);
 assert.equal(equipmentItem({...real,images:[{src,alt:"demo",demo:true}]})?.image,undefined);
 assert.equal(equipmentItem({...real,id:"other"})?.image,undefined);
 assert.equal(equipmentItem({...real,images:[{src:"https://example.com/image.jpg",alt:"external"}]})?.image,undefined);
 assert.equal(equipmentItem(machine("empty"))?.image,undefined);
 const a=equipmentItem(real)!;
 assert.equal(parseEquipmentSelection(JSON.stringify({favorites:[{...a,image:{src:"//example.com",alt:"bad"}}],compare:[]})).favorites[0].image,undefined);
});
test("four languages, cards, table, details and persistent global dock wired without catalog changes",()=>{
 const source=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
 for(const locale of ["bg","en","el","sr"] as const) assert.equal(Object.keys(equipmentCopy[locale]).length,Object.keys(equipmentCopy.bg).length);
 for(const p of ["shared/ui.tsx","catalog/public-catalog-collections.tsx","catalog/machine-experience.tsx"]) assert.match(source("src/components/"+p),/<EquipmentSelectionActions item=\{equipmentItem\(machine,/);
 assert.match(source("src/components/site/site-shell.tsx"),/<EquipmentSelectionDock key=\{locale\} locale=\{locale\}/);
 const ui=source("src/components/equipment/equipment-selection.tsx");
 assert.match(ui,/useSyncExternalStore/);assert.match(ui,/localStorage.setItem/);assert.match(ui,/aria-pressed/);assert.match(ui,/showModal/);assert.match(ui,/CategoryCover image=\{item.image\}/);
 assert.doesNotMatch(ui,/fetch\(|supabase/);
});

test("favorites trigger is in the persistent header and bottom dock exists only for comparisons",()=>{
 const source=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
 const shell=source("src/components/site/site-shell.tsx"),ui=source("src/components/equipment/equipment-selection.tsx"),css=source("src/components/equipment/equipment-selection.module.css");
 assert.match(shell,/<div className=\{styles.headerActions\}><EquipmentFavoritesTrigger locale=\{locale\}/);
 assert.match(ui,/<FavoritesContext.Provider value=\{favoritesContext\}>/);
 assert.match(ui,/aria-haspopup="dialog" aria-controls=\{selection.dialogId\}/);
 assert.match(ui,/\{showDock&&count>0&&<aside className=\{styles.dock\}/);
 assert.doesNotMatch(ui,/styles.favoriteButton/);
 assert.match(css,/left:50%;transform:translateX\(-50%\)/);
 assert.match(css,/bottom:calc\(76px \+ env\(safe-area-inset-bottom\)\)/);
});

test("compare chip title has explicit dark foreground against its light background",()=>{
 const css=readFileSync(new URL("../../src/components/equipment/equipment-selection.module.css",import.meta.url),"utf8");
 assert.match(css,/\.chip\{[^}]*background:#e8f0f7;color:#103452/);
});
