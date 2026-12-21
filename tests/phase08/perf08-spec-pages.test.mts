import {test} from "node:test";
import assert from "node:assert/strict";
import {createAnonymousCatalogReader} from "../../src/services/cloud-catalog/reader.ts";
import {firstPageTotal, readRemainingSpecPages} from "../../src/services/cloud-catalog/parallel-spec-pages.ts";
const config={url:"https://example.invalid",key:"sb_publishable_test"};
test("unknown and inconsistent ranges do not enable parallel reads",()=>{
  assert.equal(firstPageTotal("0-1/5",2,20000),5);
  for(const range of [null,"0-1/*","1-2/5","0-2/5","0-1/20001"])
    assert.equal(firstPageTotal(range,2,20000),null);
});
test("specification pages are read concurrently and returned in order", async()=>{
  let active=0, peak=0; const offsets:number[]=[];
  const read=createAnonymousCatalogReader(config,async input=>{
    const offset=Number(new URL(String(input)).searchParams.get("offset")); offsets.push(offset);
    active++; peak=Math.max(peak,active);
    await new Promise(resolve=>setTimeout(resolve,5)); active--;
    const length=Math.min(2,7-offset);
    return Response.json(Array.from({length},(_,i)=>({id:String(offset+i)})),{headers:{"Content-Range":`${offset}-${offset+length-1}/7`}});
  });
  const rows=await read("machine_specifications","bg");
  assert.deepEqual(rows.map(row=>row.id),["0","1","2","3","4","5","6"]);
  assert.deepEqual(offsets,[0,2,4,6]); assert.ok(peak>1 && peak<=4);
});
test("a changed range falls back to sequential reads",async()=>{
  let changed=false; const offsets:number[]=[];
  const read=createAnonymousCatalogReader(config,async input=>{
    const offset=Number(new URL(String(input)).searchParams.get("offset")); offsets.push(offset);
    const length=Math.min(2,5-offset);
    const range=offset===2&&!changed?(changed=true,"2-3/6"):`${offset}-${offset+length-1}/5`;
    return Response.json(Array.from({length},(_,i)=>({id:String(offset+i)})),{headers:{"Content-Range":range}});
  });
  assert.equal((await read("machine_specifications","bg")).length,5);
  assert.deepEqual(offsets,[0,2,4,2,4]);
});
test("invalid size never schedules reads",async()=>{
  assert.equal(await readRemainingSpecPages(5,0,async()=>{throw Error("unexpected")}),null);
});
