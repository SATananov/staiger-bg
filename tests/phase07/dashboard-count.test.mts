import assert from "node:assert/strict";
import {test} from "node:test";
import {parseDashboardCount} from "../../src/lib/admin/dashboard-count.ts";

test("dashboard counts distinguish confirmed zero from unavailable data",()=>{
 assert.deepEqual(parseDashboardCount({count:0}),{kind:"ready",count:0});
 assert.deepEqual(parseDashboardCount({count:12}),{kind:"ready",count:12});
 for(const value of [null,{}, {count:null},{count:-1},{count:1.5},{count:"2"},{count:Infinity}]){
  assert.deepEqual(parseDashboardCount(value),{kind:"unavailable"});
 }
});
