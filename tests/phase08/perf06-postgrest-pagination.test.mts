import {test} from "node:test";
import assert from "node:assert/strict";
import {isLastPostgrestPage} from "../../src/services/cloud-catalog/postgrest-pagination.ts";
import {createAnonymousCatalogReader} from "../../src/services/cloud-catalog/reader.ts";

test("only a matching final range ends pagination", () => {
  assert.equal(isLastPostgrestPage("0-1/2",0,2),true);
  assert.equal(isLastPostgrestPage("2-3/4",2,2),true);
  for (const range of [null,"0-1/*","0-1/3","1-2/2","0-0/2","garbage","0-1/9007199254740999"])
    assert.equal(isLastPostgrestPage(range,0,2),false);
  assert.equal(isLastPostgrestPage("*/0",0,0),false);
});

test("reader avoids the final empty request when the total is known", async () => {
  let calls=0;
  const read=createAnonymousCatalogReader({url:"https://example.invalid",key:"sb_publishable_test"},async (_input,init)=>{
    calls++;
    assert.equal(new Headers(init?.headers).get("prefer"),"count=exact");
    return Response.json([{id:"a"},{id:"b"}],{headers:{"Content-Range":"0-1/2"}});
  });
  assert.equal((await read("machines","bg")).length,2);
  assert.equal(calls,1);
});
