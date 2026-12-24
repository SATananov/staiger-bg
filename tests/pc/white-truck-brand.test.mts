import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
test("transport illustration and brand are shared across public pages",()=>{
 for(const file of ["src/components/company/company-about.tsx","src/components/transport/transport-experience.tsx"]){
  const source=readFileSync(file,"utf8");
  assert.match(source,/transport-white-lowloader\.webp/);
  assert.match(source,/logo-master\.svg/);
  assert.match(source,/brandStyles\.truckLogo/);
 }
 assert.ok(statSync("public/images/transport-editorial/transport-white-lowloader.webp").size>1000);
});
test("published about photos retain their own branding",()=>{
 assert.match(readFileSync("src/components/company/company-about.tsx","utf8"),/slot==="transport"&&!published/);
});
