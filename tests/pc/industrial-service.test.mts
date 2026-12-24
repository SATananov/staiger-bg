import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path:string)=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
test("UX-04A routes only service to its dedicated experience",()=>{
 const page=read("src/components/site/site-content-page.tsx");
 assert.match(page,/slug==="service"\?<IndustrialService locale=\{locale\} content=\{content\}\/>:isShowcasePage/);
});
test("UX-04A preserves published content, contact sources and photo API",()=>{
 const source=read("src/components/service/industrial-service.tsx");
 for(const value of ["content.title","content.lead","content.sections.map","contacts.servicePhone","contacts.serviceEmail","/api/public-showcase-photos?page=service","/service/mobile","encodeURIComponent"]) assert.ok(source.includes(value),value);
 for(const locale of ["bg","en","el","sr"]) assert.ok(source.includes(locale+":{call:"));
});
test("UX-04A inherits brand colors and includes responsive layout",()=>{
 const css=read("src/components/service/industrial-service.module.css");
 assert.match(css,/var\(--color-navy\)/); assert.match(css,/var\(--color-red\)/); assert.match(css,/@media\(max-width:760px\)/);
});
