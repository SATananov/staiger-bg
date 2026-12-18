import test from "node:test";
import assert from "node:assert/strict";
import {bundleWords} from "../../src/lib/admin/rental-workspace-labels.ts";
import {RENTAL_KINDS} from "../../src/lib/admin/rental-documents.ts";

test("Rental bundle labels are available in all admin languages",()=>{
 for(const locale of ["bg","en","el","sr"]){
  const words=bundleWords(locale);
  assert.ok(words.create);
  assert.ok(words.preview);
  assert.ok(words.draftWarning);
 }
 assert.equal(new Set(RENTAL_KINDS).size,11);
});
