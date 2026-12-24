import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("company experience preserves published content and photo slots",()=>{
 const source=read("src/components/company/company-about.tsx");
 for(const value of ["/api/public-about-photos","content.lead","content.sections","photoSlots","photoLabels","/contacts","/service"])assert.ok(source.includes(value),value);
 for(const locale of ["bg","en","el","sr"])assert.ok(source.includes(locale+":{profile:"));
});
test("company illustrations and existing service and transport fallbacks are present",()=>{
 for(const path of ["public/images/about-editorial/about-hero.webp","public/images/about-editorial/about-office.webp","public/images/service-editorial/service-workshop.webp","public/images/transport-editorial/transport-lowloader.webp"])
  assert.ok(existsSync(new URL("../../"+path,import.meta.url)),path);
});
