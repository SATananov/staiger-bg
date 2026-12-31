import test from "node:test";
import assert from "node:assert/strict";
import {formatBulgarianDate,parseBulgarianDate} from "../src/lib/admin/bulgarian-date.ts";

test("Bulgarian dates round trip to ISO",()=>{
 for(const [bg,iso] of [["31.12.2026","2026-12-31"],["29.02.2028","2028-02-29"],["01.01.2027","2027-01-01"]]){
  assert.equal(parseBulgarianDate(bg),iso);
  assert.equal(formatBulgarianDate(iso),bg);
 }
});
test("invalid and ambiguous dates are rejected",()=>{
 for(const date of ["29.02.2027","31.04.2027","00.12.2026","12/31/2026","2026-12-31",""])assert.equal(parseBulgarianDate(date),null);
});
