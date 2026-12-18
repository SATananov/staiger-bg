import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseCustomerNames,readCustomerNames,customerDisplayName,customerNamesFromForm} from "../../src/lib/admin/customer-names.ts";

test("localized customer names preserve the original and fall back per language",()=>{
  const names=parseCustomerNames({el:" Γεώργιος ",en:"Georgios",bg:"Георги"});
  assert.deepEqual(names,{bg:"Георги",en:"Georgios",el:"Γεώργιος"});
  assert.equal(customerDisplayName("Γεώργιος",names!,"en"),"Georgios");
  assert.equal(customerDisplayName("Γεώργιος",names!,"sr"),"Γεώργιος");
  assert.deepEqual(readCustomerNames({name:"Original"}),{});
});
test("reject malformed names and accept empty optional fields",()=>{
  assert.equal(parseCustomerNames({en:12}),null);
  assert.equal(parseCustomerNames({fr:"Name"}),null);
  assert.equal(parseCustomerNames({en:"x".repeat(181)}),null);
  assert.equal(parseCustomerNames({en:"A\nB"}),null);
  const form=new FormData();form.set("localized_name_el","Όνομα");
  assert.deepEqual(customerNamesFromForm(form),{el:"Όνομα"});
});
test("migration keeps guarded atomic writes and supports alias search",()=>{
  const sql=readFileSync("docs/database-review/20261218000300_adm_v40_customer_names.sql","utf8");
  assert.match(sql,/adm_v40_customer_allowed/);
  assert.match(sql,/admin_v40_customer_save_reference/);
  assert.match(sql,/jsonb_each_text\(c.localized_names\)/);
  assert.match(sql,/REVOKE ALL ON FUNCTION/);
});
