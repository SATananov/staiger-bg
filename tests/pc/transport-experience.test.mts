import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {transportFields,transportMailto} from "../../src/services/transport-enquiry.ts";
test("transport enquiry includes and encodes route and load details",()=>{
 const labels={pickup:"Pickup",delivery:"Delivery",load:"Load",weight:"Weight",dimensions:"Size",date:"Date"};
 const values={pickup:"Sofia & area",delivery:"Plovdiv",load:"Lift",weight:"5 t",dimensions:"3 x 2 m",date:"2026-12-22"};
 const url=transportMailto("office@example.com","Transport",labels,values);
 const params=new URLSearchParams(url.split("?")[1]);
 assert.equal(params.get("subject"),"Transport");
 for(const key of transportFields) assert.ok(params.get("body")?.includes(labels[key]+": "+values[key]));
});
test("transport keeps published content and bundled illustration",()=>{
 const read=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
 assert.match(read("src/app/[locale]/transport/page.tsx"),/publishedPage\("transport",locale\)/);
 const source=read("src/components/transport/transport-experience.tsx");
 for(const locale of ["bg","en","el","sr"]) assert.ok(source.includes(locale+":{kicker:"));
 assert.ok(source.includes("public-showcase-photos?page=transport"));
 assert.ok(source.includes('type={key==="date"?"date":"text"}'));
 assert.ok(existsSync(new URL("../../public/images/transport-editorial/transport-lowloader.webp",import.meta.url)));
});
