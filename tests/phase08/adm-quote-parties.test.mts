import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const sql=readFileSync("docs/database-review/20261218000800_adm_quote_parties.sql","utf8");
const page=readFileSync("src/app/admin/workspace/client-quotes/[quoteId]/page.tsx","utf8");
test("only drafts receive missing party defaults",()=>{
 assert.match(sql,/WHERE q.state='draft'/);
 assert.match(sql,/nullif\(q.terms->>'lessor_signer',''\)/);
 assert.match(sql,/nullif\(q.terms->>'lessee_signer',''\)/);
});
test("party names are displayed and representatives are optional",()=>{
 assert.match(page,/q.snapshot.company.name/);
 assert.match(page,/q.snapshot.customer.legal_name/);
 assert.match(page,/<details>/);
 assert.match(sql,/Preparer name required/);
});
