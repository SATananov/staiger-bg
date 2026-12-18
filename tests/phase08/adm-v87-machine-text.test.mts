import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");
test("revision RPC gates staff and owner publication and protects private storage",async()=>{
 const sql=await read("docs/database-review/20261218000400_adm_v87_machine_text_revisions.sql");
 assert.match(sql,/aal2/);assert.match(sql,/p_action='publish' AND NOT private.has_role\('owner'\)/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/REVOKE ALL ON private.adm_v87_machine_revisions/);
 assert.match(sql,/FOR UPDATE/);assert.match(sql,/ERRCODE='40001'/);
});
test("drafts do not update public texts until explicit publication",async()=>{
 const sql=await read("docs/database-review/20261218000400_adm_v87_machine_text_revisions.sql");
 const save=sql.indexOf("IF p_action='save'");const publish=sql.indexOf("-- The two updates");
 assert.ok(save>0&&publish>save);
 assert.doesNotMatch(sql.slice(save,publish),/UPDATE public\.(machine|listing)_translations/);
 assert.match(sql.slice(publish),/UPDATE public.machine_translations/);
 assert.match(sql.slice(publish),/UPDATE public.listing_translations/);
});
