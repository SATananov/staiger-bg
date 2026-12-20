import test from "node:test";
import assert from "node:assert/strict";
import {calendarLabel} from "../../src/services/machine-calendar.ts";
test("rental dates are localized",()=>{
 assert.equal(calendarLabel("bg",{status:"rented",ends_on:"2026-12-25"}),"Под наем · до 25.12.2026");
 assert.equal(calendarLabel("en",{status:"repair",ends_on:null}),"In service");
});
test("planned and closed entries stay private",()=>{
 assert.equal(calendarLabel("bg",{status:"planned",ends_on:"2026-12-25"}),null);
 assert.equal(calendarLabel("bg",{status:"closed",ends_on:null}),null);
});
test("sold and available have no date suffix",()=>{
 assert.equal(calendarLabel("bg",{status:"sold",ends_on:"2026-12-25"}),"Продадена");
 assert.equal(calendarLabel("bg",{status:"available",ends_on:null}),"Налична");
});
