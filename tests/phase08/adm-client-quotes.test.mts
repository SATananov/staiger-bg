import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {quoteTerms,parseQuote} from "../../src/lib/admin/client-quote.ts";
const sql=readFileSync("docs/database-review/20261218000600_adm_client_quotes.sql","utf8");
test("private quotations require verified customer management",()=>{
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/private.adm_v40_customer_allowed\(\)/);
 assert.match(sql,/REVOKE ALL ON private.adm_client_quotes FROM PUBLIC,anon,authenticated,service_role/);
});
test("customer deletion removes local quotation snapshots",()=>{
 assert.match(sql,/BEFORE DELETE ON private.adm_v40_customers/);
 assert.match(sql,/DELETE FROM private.adm_client_quotes WHERE customer_id=OLD.id/);
});
test("quotation terms validate decimal and currency inputs",()=>{
 const f=new FormData();
 for(const [k,v] of Object.entries({quantity:"2",rate:"100.50",currency:"eur",unit:"day",transport:"20",vat:"10",valid_until:"2027-01-01",notes:""}))f.set(k,v);
 assert.equal(quoteTerms(f)?.currency,"EUR");
 f.set("rate","-1");assert.equal(quoteTerms(f),null);
 assert.equal(parseQuote(null),null);
});
