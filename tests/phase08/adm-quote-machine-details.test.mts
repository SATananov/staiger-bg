import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
test('machine identity is captured for new quotes and existing drafts only',()=>{
 const sql=read('docs/database-review/20261218000900_adm_quote_machine_details.sql');
 assert.match(sql,/BEFORE INSERT/);assert.match(sql,/q.state='draft'/);
 assert.match(sql,/LEFT JOIN public.manufacturers/);
});
test('quote editor and print use captured machine details',()=>{
 for(const page of ['page.tsx','print/page.tsx','contract/page.tsx']){
  const s=read('src/app/admin/workspace/client-quotes/[quoteId]/'+page);
  assert.match(s,/machine.model/);assert.match(s,/machine.manufacturer/);
 }
});
