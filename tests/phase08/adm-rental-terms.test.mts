import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {quoteTerms} from "../../src/lib/admin/client-quote.ts";
const sql=readFileSync("docs/database-review/20261218000700_adm_rental_quote_terms.sql","utf8");
test("rental extension keeps role checks and version checks",()=>{
 assert.match(sql,/adm_v40_customer_allowed\(\)/);
 assert.match(sql,/q.version<>p_version/);
 assert.match(sql,/REVOKE EXECUTE ON FUNCTION public.admin_client_quote/);
});
test("rental terms and named parties are required before finalization",()=>{
 assert.match(sql,/Named parties and preparer required/);
 assert.match(sql,/Rental period and dates required/);
 assert.match(sql,/terms=terms\|\|extra/);
});
test("quote form validates rental inputs",()=>{
 const f=new FormData();
 for(const [k,v] of Object.entries({quantity:"2",rate:"100",currency:"EUR",transport:"0",vat:"",valid_until:"2027-01-01",period:"day",start:"2027-01-01T08:00",end:"2027-01-03T08:00",included_hours:"8",deposit:"100",operator:"included",lessor_signer:"A",lessee_signer:"B",prepared_name:"C"}))f.set(k,v);
 assert.equal(quoteTerms(f)?.period,"day");
 f.set("deposit","-2");assert.equal(quoteTerms(f),null);
});
