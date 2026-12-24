import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {mobileServiceMailto} from "../../src/services/mobile-service-enquiry.ts";
const read=(path:string)=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
test("mobile enquiry encodes input and includes all four fields",()=>{
 const labels={equipment:"Model",location:"Site",issue:"Issue",timing:"Date"};
 const url=mobileServiceMailto("service@example.com","Mobile service",labels,{equipment:"Lift & 2",location:"Sofia",issue:"Check",timing:"Monday"});
 assert.ok(url.startsWith("mailto:service@example.com?"));
 assert.equal(new URLSearchParams(url.split("?")[1]).get("body"),"Model: Lift & 2\nSite: Sofia\nIssue: Check\nDate: Monday");
});
test("mobile route uses dedicated experience and bundled illustration",()=>{
 assert.match(read("src/app/[locale]/service/mobile/page.tsx"),/MobileServiceExperience/);
 const source=read("src/components/service/mobile-service-experience.tsx");
 for(const locale of ["bg","en","el","sr"]) assert.ok(source.includes(locale+":{eyebrow:"));
 assert.ok(source.includes("contacts.mobileServicePhone"));
 assert.ok(existsSync(new URL("../../public/images/service-editorial/mobile-service-site.webp",import.meta.url)));
});
