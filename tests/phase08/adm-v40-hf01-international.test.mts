import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {EMPTY_CUSTOMER,CUSTOMER_PATH} from "../../src/lib/admin/customer-model.ts";
import {CUSTOMER_COUNTRIES,EMPTY_CUSTOMER_PREFERENCES,countryChoice,canonicalCountry,countryInfo,countryTaxLabels,normalizedTaxNumber,parseCustomerPreferences,internationalFromForm,internationalDetail,internationalQuery,internationalListHref,parseDuplicates} from "../../src/lib/admin/customer-international.ts";
const file=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");
const id="12345678-1234-1234-1234-123456789abc";
function form(country="България",vat=""){
 const result=new FormData();
 for(const [key,value] of Object.entries({...EMPTY_CUSTOMER,name:"Тестов клиент",country,vat,...EMPTY_CUSTOMER_PREFERENCES})){
  if(key==="contacts"||key==="interests")continue;
  result.set(key,value===null?"":String(value));
 }
 return result;
}
test("priority country aliases and city suggestions are canonical while other addresses remain free text",()=>{
 for(const alias of ["България","Bulgaria","BG"])assert.equal(countryChoice(alias),"BG");
 for(const alias of ["Гърция","Greece","GR","EL","Ελλάδα"])assert.equal(countryChoice(alias),"GR");
 for(const alias of ["Сърбия","Serbia","RS","Србија","Srbija"])assert.equal(countryChoice(alias),"RS");
 assert.equal(canonicalCountry(" Greece "),"Гърция");
 assert.equal(canonicalCountry("Германия"),"Германия");
 assert.equal(countryChoice("Германия"),"other");
 assert.deepEqual(CUSTOMER_COUNTRIES.map(c=>c.language),["bg","el","sr"]);
 assert.ok(countryInfo("BG")?.cities.some(city=>city==="Кърджали"));
 assert.ok(countryInfo("GR")?.cities.some(city=>city==="Солун"));
 assert.ok(countryInfo("RS")?.cities.some(city=>city==="Ниш"));
 const f=form("Greece","123456789");f.set("city","Малко населено място");
 assert.equal(internationalFromForm(f)?.data.city,"Малко населено място");
});
test("local tax identifiers get format normalization without legal status or currency inference",()=>{
 assert.equal(normalizedTaxNumber("GR","123456789"),"EL123456789");
 assert.equal(normalizedTaxNumber("Гърция","EL123456789"),"EL123456789");
 assert.equal(normalizedTaxNumber("RS","RS123456789"),"123456789");
 assert.equal(normalizedTaxNumber("Сърбия","123456789"),"123456789");
 assert.equal(normalizedTaxNumber("Гърция","LEGACY"),"LEGACY");
 assert.equal(countryTaxLabels("GR").vat,"Данъчен номер (ΑΦΜ / EL)");
 assert.ok(countryTaxLabels("RS").vat.includes("ПИБ"));
 assert.equal(internationalFromForm(form("greece","123456789"))?.data.vat,"EL123456789");
 assert.equal(internationalFromForm(form("RS","RS123456789"))?.data.vat,"123456789");
 assert.equal(internationalFromForm(form("BG","BG1234")),null);
 assert.equal(internationalFromForm(form("GR","EL123456789"))?.preferences.preferred_currency,"");
});
test("preferences are strictly allowlisted, accept independent language and multiple interests",()=>{
 const valid={...EMPTY_CUSTOMER_PREFERENCES,postal_code:"  12345 ",preferred_language:"sr",preferred_currency:"EUR",relationship:"partner",contact_channel:"email",interests:["sales","rentals"]};
 assert.deepEqual(parseCustomerPreferences(valid),{...valid,postal_code:"12345"});
 for(const invalid of [{...valid,postal_code:"x".repeat(21)},{...valid,preferred_language:"de"},{...valid,preferred_currency:"BTC"},{...valid,relationship:"unknown"},{...valid,contact_channel:"sms"},{...valid,interests:["sales","sales"]},{...valid,interests:["unknown"]},{...valid,interests:null}])assert.equal(parseCustomerPreferences(invalid),null);
 const f=form("Гърция","EL123456789");f.set("preferred_language","en");f.set("preferred_currency","RSD");f.append("interests","sales");f.append("interests","service");
 assert.deepEqual(internationalFromForm(f)?.preferences.interests,["sales","service"]);
 assert.equal(internationalFromForm(f)?.preferences.preferred_language,"en");
 assert.equal(internationalFromForm(f)?.preferences.preferred_currency,"RSD");
});
test("legacy rows remain parseable with empty preference defaults and original tax text",()=>{
 const row={...EMPTY_CUSTOMER,...EMPTY_CUSTOMER_PREFERENCES,id,number:"42",version:1,archived:false,country:"Greece",name:"Тест",vat:"OLD",created_at:"",updated_at:"",assignee_label:null};
 const parsed=internationalDetail(row);
 assert.equal(parsed?.country,"Greece");assert.equal(parsed?.vat,"OLD");assert.equal(parsed?.preferred_language,"");
 assert.equal(internationalDetail({...row,preferred_language:"invalid"}),null);
 assert.equal(internationalDetail({...row,id:"broken"}),null);
});
test("new customer filters remain allowlisted and are retained across pagination",()=>{
 const q=internationalQuery({q:"Тест & фирма",country:"GR",assignee:id,relationship:"partner",kind:"company",status:"all",page:"2"},15);
 const next=new URL(internationalListHref(q,3),"https://example.test");
 assert.equal(next.pathname,CUSTOMER_PATH);
 for(const [k,v] of Object.entries({q:"Тест & фирма",country:"GR",assignee:id,relationship:"partner",kind:"company",status:"all",page:"3"}))assert.equal(next.searchParams.get(k),v);
 const invalid=internationalQuery({country:"xx",assignee:"not-a-uuid",relationship:"wrong"},15);
 assert.equal(invalid.country,"all");assert.equal(invalid.assignee,"all");assert.equal(invalid.relationship,"all");
 assert.equal(internationalQuery({assignee:"unassigned"},15).assignee,"unassigned");
});
test("duplicate suggestions have a bounded, minimal response and reject malformed results",()=>{
 const candidate={id,number:"1",name:"Тест",archived:false};
 assert.deepEqual(parseDuplicates([candidate]),[candidate]);
 assert.deepEqual(parseDuplicates([]),[]);
 assert.equal(parseDuplicates(Array(6).fill(candidate)),null);
 assert.equal(parseDuplicates([{...candidate,id:"bad"}]),null);
 assert.equal(parseDuplicates([{...candidate,archived:"false"}]),null);
});
test("migration is additive and reuses the already accepted write and audit boundary",async()=>{
 const sql=await file("docs/database-review/20261217001200_adm_v40_hf01_international.sql");
 assert.match(sql,/ALTER TABLE private\.adm_v40_customers[\s\S]+ADD COLUMN postal_code/);
 assert.equal((sql.match(/ADD COLUMN/g)??[]).length,6);
 assert.match(sql,/CREATE UNIQUE INDEX adm_v40_hf01_country_registration_unique/);
 assert.match(sql,/private\.adm_v40_hf01_country_key\(country\),upper\(btrim\(registration\)\)/);
 assert.match(sql,/v_id:=public\.admin_v40_customer_save\(p_id,p_version,p_data,p_assignee\)/);
 assert.match(sql,/v_old_tax IS DISTINCT FROM v_tax/);
 assert.match(sql,/IF NOT private\.adm_v40_customer_allowed\(\) THEN/);
 assert.doesNotMatch(sql,/DROP TABLE|DELETE FROM|UPDATE private\.profiles|UPDATE private\.user_roles|UPDATE auth\.users/);
 assert.equal((sql.match(/CREATE FUNCTION public\./g)??[]).length,3);
 assert.equal((sql.match(/IF NOT private\.adm_v40_customer_allowed\(\) THEN/g)??[]).length,3);
 assert.match(sql,/REVOKE ALL ON TABLE private\.adm_v40_customers FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.admin_v40_customer_save_international[\s\S]+ TO authenticated;/);
});
test("warnings exclude the current customer, require explicit confirmation on the same form values, and never merge",async()=>{
 const sql=await file("docs/database-review/20261217001200_adm_v40_hf01_international.sql");
 assert.match(sql,/c\.id IS DISTINCT FROM p_id/);
 assert.match(sql,/length\(v_digits\)>=7/);
 assert.match(sql,/ORDER BY c\.archived,c\.name,c\.id LIMIT 5/);
 const action=await file("src/app/admin/workspace/customers/actions.ts");
 assert.match(action,/internationalFromForm\(form\)/);
 assert.match(action,/admin_v40_customer_duplicates/);
 assert.match(action,/createHash\("sha256"\)/);
 assert.match(action,/form\.get\("duplicateConfirmation"\)!==confirmation/);
 assert.match(action,/admin_v40_customer_save_names/);
 const namesSql=await file("docs/database-review/20261218000300_adm_v40_customer_names.sql");
 assert.match(namesSql,/v_id:=public\.admin_v40_customer_save_reference/);
 const model=await file("src/lib/admin/customer-international.ts");
 assert.match(model,/customerFromForm\(form\)/);
});
test("form distinguishes company employee from client contacts, keeps country choices and optional sections usable",async()=>{
 const form=await file("src/app/admin/workspace/customers/customer-form.tsx");
 assert.match(form,/Отговорен служител на Щайгер БГ/);
 assert.match(form,/Допълнителни лица за контакт при клиента/);
 assert.match(form,/name="city" value=\{values.city\}/);
 assert.match(form,/CustomerCombobox/);
 assert.match(form,/Друга държава/);
 assert.match(form,/name="country"/);
 assert.match(form,/name="duplicateConfirmation"/);
 assert.match(form,/Търговски предпочитания/);
 assert.match(form,/useActionState/);
 assert.match(form,/useState<InternationalCustomer>/);
 const detail=await file("src/app/admin/workspace/customers/[customerId]/page.tsx");
 assert.match(detail,/internationalDetail/);
 const list=await file("src/app/admin/workspace/customers/page.tsx");
 assert.match(list,/p_country:query\.country/);
 assert.match(list,/p_assignee:query\.assignee/);
 assert.match(list,/internationalListHref/);
});
