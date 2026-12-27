import test from "node:test";
import assert from "node:assert/strict";
import {fleetDay,indexFleetEntries,monthCells,shiftMonth,type FleetEntry} from "../../src/app/admin/workspace/availability/fleet-calendar.ts";
const machine={machine_id:"m",listing_ids:["l"],status:"available"};
const today="2026-12-27";
const entry=(patch:Partial<FleetEntry>={}):FleetEntry=>({id:"a",listing_id:"l",source:"reservation",status:"reserved",starts_on:"2026-12-27",ends_on:"2026-12-29",...patch});
test("month grid handles leap years and year boundaries",()=>{
 assert.equal(monthCells("2028-02-01").filter(Boolean).length,29);
 assert.equal(shiftMonth("2026-12-27",1),"2027-01-01");
 assert.equal(monthCells("2026-12-01").length%7,0);
});
test("inclusive periods and unique machine indexing",()=>{
 const e=entry();const index=indexFleetEntries([machine],[e]);
 assert.equal(index.get("m")?.length,1);
 assert.equal(fleetDay(machine,[e],"2026-12-29",today).status,"reserved");
 assert.equal(fleetDay(machine,[e],"2026-12-30",today).status,"available");
});
test("overlap and unconfirmed return require review",()=>{
 assert.equal(fleetDay(machine,[entry(),entry({id:"b",status:"repair",source:"maintenance"})],today,today).status,"review");
 assert.equal(fleetDay(machine,[entry({status:"rented"})],"2026-12-30",today).status,"review");
});
test("missing status and historical gaps remain unknown",()=>{
 assert.equal(fleetDay({...machine,status:"unknown"},[],today,today).status,"unknown");
 assert.equal(fleetDay(machine,[],"2026-12-26",today).status,"unknown");
});
test("sold inventory is not marked available by a stale available entry",()=>{
 assert.equal(fleetDay({...machine,status:"sold"},[entry({status:"available"})],today,today).status,"sold");
});
