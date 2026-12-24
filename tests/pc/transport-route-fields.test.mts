import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {countryCodes,findTransportCity,transportCities} from "../../src/services/transport-cities.ts";
import {transportMailto} from "../../src/services/transport-enquiry.ts";
test("city selection is restricted to known country and city pairs",()=>{
 for(const country of countryCodes){
  assert.ok(transportCities[country].length>5);
  assert.equal(new Set(transportCities[country].map(c=>c.id)).size,transportCities[country].length);
  for(const city of transportCities[country]){
   assert.equal(findTransportCity(country,city.id),city);
   assert.ok(Number.isFinite(city.lat)&&Number.isFinite(city.lon));
  }
 }
 assert.equal(findTransportCity("GR","sofia"),undefined);
 assert.equal(findTransportCity("XX","sofia"),undefined);
});
test("estimated distance is included in the prepared email",()=>{
 const labels={pickup:"P",delivery:"D",load:"L",weight:"W",dimensions:"S",date:"T"};
 const values={pickup:"Sofia",delivery:"Plovdiv",load:"Lift",weight:"5t",dimensions:"3m",date:""};
 const url=transportMailto("office@example.com","Transport",labels,values,"Distance: 145 km");
 assert.ok(new URLSearchParams(url.split("?")[1]).get("body")?.includes("Distance: 145 km"));
});
test("route fields preserve city and address selection and distance disclosure",()=>{
 const read=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
 const source=read("src/components/transport/transport-route-fields.tsx");
 for(const value of ["<select","/api/transport-distance?","distanceInfo","OpenStreetMap","AbortController"])assert.ok(source.includes(value));
 assert.match(read("src/components/transport/transport-experience.module.css"),/left:74.5%/);
});
