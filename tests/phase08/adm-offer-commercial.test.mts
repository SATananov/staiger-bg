import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const sql=readFileSync("docs/database-review/20261218000500_adm_offer_commercial_revisions.sql","utf8");
test("commercial revisions remain private and require verified staff",()=>{
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON private.adm_offer_revisions FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/auth.jwt\(\)->>'aal'/);
 assert.match(sql,/p_action='publish' AND NOT private.has_role\('owner'\)/);
});
test("drafts do not update live offers before publication",()=>{
 assert.ok(sql.indexOf("RETURN jsonb_build_object('state','draft'")<sql.indexOf("UPDATE public.listings SET publication_status='draft'"));
 assert.match(sql,/r.base_version<>l.row_version/);
 assert.match(sql,/UPDATE public.listings SET price_mode=/);
});
test("commercial status and price validation distinguish rental and sale",()=>{
 assert.match(sql,/v_mode='on_request' AND v_amount IS NOT NULL/);
 assert.match(sql,/'rented','unavailable'/);
 assert.match(sql,/'sold','withdrawn'/);
});
