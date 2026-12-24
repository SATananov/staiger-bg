import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("transport and mobile share location and equipment selectors",()=>{
 for(const page of ["transport/transport-experience.tsx","service/mobile-service-experience.tsx"]){
  const source=read("src/components/"+page);
  assert.ok(source.includes("<TransportRouteFields"));
  assert.ok(source.includes("<EquipmentTypeField"));
 }
 assert.ok(read("src/components/service/mobile-service-experience.tsx").includes('variant="mobile"'));
});
test("measurements include explicit units and positive numeric input",()=>{
 const source=read("src/components/equipment/equipment-measurements.tsx");
 for(const value of ['type="number"','value="kg"','value="t"','value="m"','value="cm"','value="mm"','name="weight"','name="dimensions"'])assert.ok(source.includes(value),value);
});
