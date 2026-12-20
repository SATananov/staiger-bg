import test from "node:test";
import assert from "node:assert/strict";
import { cloudCoverCandidates } from "../../src/services/cloud-catalog/cover-candidates.ts";

test("covers use at most eight matching published catalog offers in order", () => {
  const categories=[{id:"c",kind:"sales",slug:"c",name:"C"},{id:"c",kind:"rentals",slug:"c",name:"C"}];
  const offers=[...Array.from({length:10},(_,i)=>({machine:{id:String(i),kind:"sales",categoryId:"c"}})),
    {machine:{id:"r",kind:"rentals",categoryId:"c"}}];
  const result=cloudCoverCandidates({categories,offers} as never,categories as never);
  assert.deepEqual(result,{"sales:c":["0","1","2","3","4","5","6","7"],"rentals:c":["r"]});
});
