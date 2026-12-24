import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=(path:string)=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
test("service refinement retains published content and contact links",()=>{
 const source=read("src/components/service/industrial-service.tsx");
 for(const value of ["public-showcase-photos","content.sections","contacts.servicePhone","contacts.serviceEmail","/service/mobile","t.steps","logo-master.svg"]) assert.ok(source.includes(value),value);
 for(const locale of ["bg","en","el","sr"]) assert.ok(source.includes(locale+":{call:"));
});
test("local illustrative service images are bundled",()=>{
 for(const kind of ["hero","repair","inspection","mobile","workshop"])
  assert.ok(existsSync(new URL("../../public/images/service-editorial/service-"+kind+".webp",import.meta.url)),kind);
});
test("comparison dock is restricted to catalog routes without clearing selection",()=>{
 const source=read("src/components/equipment/equipment-selection.tsx");
 assert.match(source,/showDock&&count>0/);
 assert.match(source,/usePathname/);
 assert.match(source,/sales\|rentals/);
});
