import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {companyFormValues,effectiveCompanyLogo,ORIGINAL_COMPANY_LOGO} from "../../src/lib/admin/company-brand-defaults.ts";
import type {CompanyV33} from "../../src/lib/admin/company-v33-model.ts";
const empty:CompanyV33={companyName:"",address:"",email:"",phone:"",website:"",version:0,eik:"",vatNumber:"",representative:"",logoBase64:null};
const defaults={companyName:"Щайгер БГ",email:"office@example.test",phone:"123 / 456",website:"https://example.test"};
test("original company logo is available immediately and returns when override is removed",async()=>{
 assert.equal(effectiveCompanyLogo(empty),ORIGINAL_COMPANY_LOGO);
 const bytes=await readFile(new URL("../../public"+ORIGINAL_COMPANY_LOGO,import.meta.url),"utf8");
 assert.match(bytes,/<svg/);
 assert.equal(effectiveCompanyLogo({...empty,logoBase64:"test"}),"data:image/webp;base64,test");
 const restored:CompanyV33={...empty,version:3,logoBase64:null};
 assert.equal(effectiveCompanyLogo(restored),ORIGINAL_COMPANY_LOGO);
});
test("known contacts are suggestions only for the initial form; legal data is never invented",()=>{
 assert.deepEqual(companyFormValues(empty,defaults),{...empty,...defaults});
 assert.equal(empty.companyName,"");
 const saved={...empty,version:1,companyName:"Записано име",phone:""};
 assert.deepEqual(companyFormValues(saved,defaults),saved);
 assert.equal(companyFormValues(empty,defaults).eik,"");
 assert.equal(companyFormValues(empty,defaults).vatNumber,"");
 assert.equal(companyFormValues(empty,defaults).representative,"");
 assert.equal(companyFormValues(empty,defaults).address,"");
});
test("prefill uses existing project contact sources and restoration uses old guarded action",async()=>{
 const page=await readFile(new URL("../../src/app/admin/workspace/settings/page.tsx",import.meta.url),"utf8");
 assert.match(page,/companyName:brand.companyName,email:contacts.officeEmail/);
 assert.match(page,/phone:contacts.salesPhone\+" \/ "\+contacts.rentalsPhone/);
 assert.match(page,/website:"https:\/\/steiger-bg.com"/);
 assert.match(page,/src=\{effectiveCompanyLogo\(company\)\}/);
 assert.match(page,/Възстанови оригиналното лого/);
 assert.match(page,/name="operation" value="remove"/);
 assert.match(page,/requireStaffPage\("presence:touch"\)/);
});
