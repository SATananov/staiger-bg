import test from "node:test";
import assert from "node:assert/strict";
import { createAnonymousCoverBatchReader } from "../../src/services/cloud-catalog/cover-batch-reader.ts";
const id="b79810e3-ec76-45e5-84a5-1bb7430b6e2e";
test("batch reader uses one anonymous RPC for multiple listings",async()=>{
 let calls=0;
 const read=createAnonymousCoverBatchReader({url:"https://example.supabase.co",key:"sb_publishable_test"},(async (_url,init)=>{
   calls++; assert.equal(init?.method,"POST");
   assert.deepEqual(JSON.parse(String(init?.body)).p_listing_ids,[id,id]);
   return Response.json([]);
 }) as typeof fetch);
 assert.deepEqual(await read([id,id]),[]); assert.equal(calls,1);
});
test("rejects invalid batches and privileged credentials",async()=>{
 assert.throws(()=>createAnonymousCoverBatchReader({url:"https://example.supabase.co",key:"secret"}));
 const read=createAnonymousCoverBatchReader({url:"https://example.supabase.co",key:"sb_publishable_test"});
 await assert.rejects(read([])); await assert.rejects(read(["bad"]));
});
