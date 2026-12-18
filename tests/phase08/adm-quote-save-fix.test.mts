import test from "node:test";
import assert from "node:assert/strict";
import {rentalBillableUnits,estimateQuoteTax} from "../../src/lib/admin/quote-tax.ts";

test("rental duration and totals use the selected unit",()=>{
 const start="2026-12-18T12:45",end="2026-12-26T12:45";
 assert.equal(rentalBillableUnits("hour",start,end),192);
 assert.equal(rentalBillableUnits("day",start,end),8);
 assert.equal(rentalBillableUnits("hour",end,start),null);
 assert.deepEqual(estimateQuoteTax("192","15","0","bg_standard",""),{net:"2880.00",vat:"576.00",total:"3456.00"});
});
