import test from "node:test";
import assert from "node:assert/strict";
import {RENTAL_KINDS,RENTAL_FIELDS,parseRentalDocument} from "../../src/lib/admin/rental-documents.ts";
import {fieldsFor,rentalWords} from "../../src/lib/admin/rental-document-labels.ts";
test("all document types and fields are translated",()=>{
 for(const lang of ["bg-BG","en-GB","el-GR","sr-Latn-RS"]){
  const w=rentalWords(lang);
  for(const kind of RENTAL_KINDS){assert.ok(w.types[kind]);for(const field of fieldsFor[kind]){assert.ok(RENTAL_FIELDS.includes(field));assert.ok(w.fields[field]);}}
 }
});
test("reject malformed document responses",()=>{
 for(const value of [null,{},[],{id:"x",kind:"contract",state:"draft",version:1}])assert.equal(parseRentalDocument(value),null);
});
