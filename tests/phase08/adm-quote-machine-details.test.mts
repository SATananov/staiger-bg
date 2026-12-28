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
 const base='src/app/admin/workspace/client-quotes/';
 const editor=read(base+'[quoteId]/page.tsx');
 assert.match(editor,/const machine\s*=\s*q\.snapshot\.machine\b/);
 assert.match(editor,/machine\.model\b/);
 assert.match(editor,/machine\.manufacturer\b/);
 for(const [page,contract] of [['print/page.tsx','false'],['contract/page.tsx','true']]){
  const route=read(base+'[quoteId]/'+page);
  assert.match(route,/const q=parseQuote\(data\)/);
  assert.match(route,/const preview=\{\.\.\.q,snapshot:\{\.\.\.q\.snapshot,language\}\}/);
  assert.match(route,/quotePreviewLanguage\(query\.lang,q\.snapshot\.language\)/);
  assert.match(route,new RegExp('<QuoteDocument quote=\\{preview\\} contract=\\{'+contract+'\\}/>'));
 }
 const shared=read(base+'quote-document.tsx');
 assert.match(shared,/const s=q\.snapshot/);
 assert.match(shared,/fact\(m\.model,s\.machine\.model\)/);
 assert.match(shared,/fact\(m\.maker,s\.machine\.manufacturer\)/);
});

test('preview language is limited to supported locales and falls back safely',async()=>{
 const {quotePreviewLanguage}=await import('../../src/lib/admin/quote-preview-language.ts');
 assert.equal(quotePreviewLanguage('en-GB','bg-BG'),'en-GB');
 assert.equal(quotePreviewLanguage('invalid','el-GR'),'el-GR');
 assert.equal(quotePreviewLanguage(['en-GB'],'invalid'),'bg-BG');
});
