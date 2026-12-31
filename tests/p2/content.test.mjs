import test from "node:test";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {publishedResult,PublishedPageUnavailable} from "../../src/lib/custom-pages/published-result.ts";
import {changeTemplate} from "../../src/lib/custom-pages/template-change.ts";
import {validInternalPath,localizeInternalPath} from "../../src/lib/site-navigation/internal-path.ts";
const valid=x=>!!x&&typeof x.title==="string";
test("B3 distinguishes unpublished from failures and invalid payloads",async()=>{
 assert.equal(await publishedResult(Response.json(null),valid),null);
 assert.deepEqual(await publishedResult(Response.json({title:"Page"}),valid),{title:"Page"});
 for(const r of [new Response("",{status:503}),new Response("invalid"),Response.json({error:"unavailable"})])
  await assert.rejects(()=>publishedResult(r,valid),PublishedPageUnavailable);
});
test("B4 retains all block data and translations across blank and other templates",()=>{
 const texts=Object.fromEntries(["bg","en","el","sr"].map(l=>[l,{title:l,lead:l+" lead",body:l+" body"}]));
 const block={id:"123",kind:"gallery",visible:true,texts,images:["a","b","c","d","e","f"],url:""};
 const original={texts,cover:"cover",template:"gallery",blocks:[block]};
 const defaults={standard:["text"],service:["contact"],gallery:["gallery"]};
 const make=kind=>({kind});
 const blank=changeTemplate(original,"blank",make,defaults);
 assert.equal(blank.template,undefined);
 assert.deepEqual(blank.blocks,original.blocks);
 assert.deepEqual(blank.texts,original.texts);
 assert.equal(blank.cover,original.cover);
 const next=changeTemplate(blank,"service",make,defaults);
 assert.deepEqual(next.blocks,original.blocks);
 assert.equal(next.template,"service");
 assert.equal(original.template,"gallery");
 assert.deepEqual(changeTemplate({...original,blocks:[]},"standard",make,defaults).blocks,[{kind:"text"}]);
});
test("B5 validates internal paths and localizes all four languages",()=>{
 for(const path of ["/service/mobile","/nova-stranica","/rentals"])assert.equal(validInternalPath(path),true);
 for(const path of ["https://example.com","//evil.example","/bg/page","/admin","/api/x","/a/../b","/a?x=1","/a#x","/a%2fb","/a--b","/a-","/a\\b","/auth/login",""])
  assert.equal(validInternalPath(path),false,path);
 for(const locale of ["bg","en","el","sr"])assert.equal(localizeInternalPath(locale,"/nova-stranica"),"/"+locale+"/nova-stranica");
});
test("B5 SQL retains authorization and validates internal paths",()=>{
 const sql=readFileSync(new URL("../../supabase/migrations/20261231000200_site_navigation_internal_links.sql",import.meta.url),"utf8");
 assert.match(sql,/staff_v6_site_assert/);
 assert.match(sql,/<>\x27aal2\x27/);
 assert.match(sql,/Invalid internal path/);
 assert.match(sql,/target=\x27custom\x27/);
});
