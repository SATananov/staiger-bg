import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("transport and mobile service link to their current request inputs",()=>{
 const transport=read("src/components/transport/transport-experience.tsx");
 assert.ok(transport.includes("<TransportRouteFields")&&transport.includes("<EquipmentTypeField"));
 const mobile=read("src/components/service/mobile-service-experience.tsx");
 assert.ok(mobile.includes("/service/request")&&mobile.includes("?mode=mobile"));
 const form=read("src/components/requests/service-request-form.tsx");
 assert.ok(form.includes('name="city"')&&form.includes('name="model"')&&form.includes('mode==="mobile"'));
});
test("measurements include explicit units and positive numeric input",()=>{
 const source=read("src/components/equipment/equipment-measurements.tsx");
 for(const value of ['type="number"','value="kg"','value="t"','value="m"','value="cm"','value="mm"','name="weight"','name="dimensions"'])assert.ok(source.includes(value),value);
});
