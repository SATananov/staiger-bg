import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");
test("list links to explicit archive, restore and owner deletion confirmation",async()=>{
 const list=await read("src/app/admin/workspace/customers/page.tsx");
 assert.match(list,/manage=delete#customer-management/);
 assert.match(list,/staff\.roles\.includes\("owner"\)/);
 assert.match(list,/"restore":"archive"/);
 const detail=await read("src/app/admin/workspace/customers/[customerId]/page.tsx");
 assert.match(detail,/action=\{archiveCustomer\}/);
 assert.match(detail,/action=\{deleteCustomer\}/);
 assert.match(detail,/name="number" required/);
});
test("delete keeps owner, version, confirmation and dependency checks",async()=>{
 const sql=await read("docs/database-review/20261218000200_adm_v40_customer_actions.sql");
 assert.match(sql,/user_has_role\(auth.uid\(\),'owner'\)/);
 assert.match(sql,/c.version=p_version/);
 assert.match(sql,/p_number IS DISTINCT FROM v_number/);
 assert.match(sql,/confrelid=/);
 assert.match(sql,/customer_deleted/);
});
