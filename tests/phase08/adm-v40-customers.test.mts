import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {CUSTOMER_PATH,CUSTOMER_PERMISSION,EMPTY_CUSTOMER,EMPTY_CONTACT,CONTACT_LIMIT,normalizeCustomer,customerFromForm,customerVersion,customerQuery,customerListHref,customerError} from "../../src/lib/admin/customer-model.ts";
import {canPerformAdminOperation,hasPermission,type StaffRole} from "../../src/lib/admin/permissions.ts";
import {visibleAdminNavigation} from "../../src/lib/admin/phase07-navigation.ts";
import {ROLE_MATRIX,matrixCell} from "../../src/lib/admin/staff-workspace.ts";
const file=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");
const fixture={...EMPTY_CUSTOMER,name:"  Тестова фирма  ",registration:"123456789",vat:"bg123456789",email:"test@example.test",contacts:[{...EMPTY_CONTACT,name:" Лице за контакт ",phone:"123"}]};
test("customer management defaults to owner and admin after two-factor verification only",()=>{
 for(const role of ["owner","admin","editor","clerk","employee"] as StaffRole[]){
   const allowed=role==="owner"||role==="admin";
   assert.equal(hasPermission([role],CUSTOMER_PERMISSION),allowed);
   assert.equal(canPerformAdminOperation([role],"aal1",CUSTOMER_PERMISSION),false);
   assert.equal(canPerformAdminOperation([role],"aal2",CUSTOMER_PERMISSION),allowed);
   assert.equal(visibleAdminNavigation([role]).flatMap(g=>g.items).some(i=>i.href===CUSTOMER_PATH),allowed);
   assert.equal(matrixCell(role,CUSTOMER_PERMISSION),allowed?"Да":"—");
 }
 assert.equal(hasPermission([],CUSTOMER_PERMISSION),false);
 assert.ok(ROLE_MATRIX.some(r=>r.permission===CUSTOMER_PERMISSION));
});
test("company values are normalized without inventing legal identifiers",()=>{
 const value=normalizeCustomer(fixture);
 assert.ok(value);
 assert.equal(value.name,"Тестова фирма");
 assert.equal(value.registration,"123456789");
 assert.equal(value.vat,"BG123456789");
 assert.equal(value.contacts[0]?.name,"Лице за контакт");
 assert.equal(normalizeCustomer({...EMPTY_CUSTOMER,name:"Клиент"})?.registration,"");
 assert.equal(normalizeCustomer({...fixture,registration:"1234"}),null);
 assert.equal(normalizeCustomer({...fixture,vat:"BG1234"}),null);
 assert.equal(normalizeCustomer({...fixture,country:"Германия",registration:"HRB 12345",vat:"DE123456789"})?.vat,"DE123456789");
});
test("personal customers do not store EIK, VAT, representative or national personal identifier fields",()=>{
 assert.ok(normalizeCustomer({...EMPTY_CUSTOMER,kind:"person",name:"Тестово лице"}));
 assert.equal(normalizeCustomer({...fixture,kind:"person"}),null);
 assert.equal(normalizeCustomer({...EMPTY_CUSTOMER,kind:"person",name:"Лице",representative:"Друг"}),null);
});
test("required fields, bounded values, contact cardinality and malformed contacts fail closed",()=>{
 assert.equal(normalizeCustomer({...fixture,name:"  "}),null);
 assert.equal(normalizeCustomer({...fixture,country:""}),null);
 assert.equal(normalizeCustomer({...fixture,notes:"a".repeat(3001)}),null);
 assert.equal(normalizeCustomer({...fixture,phone:"test\nvalue"}),null);
 assert.equal(normalizeCustomer({...fixture,email:"wrong"}),null);
 assert.equal(normalizeCustomer({...fixture,assignee:"not-a-uuid"}),null);
 assert.equal(normalizeCustomer({...fixture,contacts:Array.from({length:CONTACT_LIMIT+1},()=>({...EMPTY_CONTACT,name:"Тест"}))}),null);
 assert.equal(normalizeCustomer({...fixture,contacts:[{...EMPTY_CONTACT,email:"a@example.test"}]}),null);
 assert.equal(normalizeCustomer({...fixture,contacts:[{...EMPTY_CONTACT,name:"Тест",email:"broken"}]}),null);
 assert.deepEqual(normalizeCustomer({...fixture,contacts:[EMPTY_CONTACT]})?.contacts,[]);
 assert.equal(normalizeCustomer({...fixture,contacts:null}),null);
});
test("the complete form can include multiple contacts, and missing fields do not silently become data",()=>{
 const form=new FormData();
 for(const [key,value] of Object.entries(fixture)){
   if(key==="contacts")continue;
   form.set(key,value===null?"":String(value));
 }
 form.set("contactName0","Име 1");form.set("contactPhone0","123");
 form.set("contactName1","Име 2");form.set("contactEmail1","second@example.test");
 const parsed=customerFromForm(form);
 assert.equal(parsed?.contacts.length,2);
 form.delete("name");assert.equal(customerFromForm(form),null);
 form.set("name","Тест");form.set("registration",new Blob(["test"]),"test.txt");
 assert.equal(customerFromForm(form),null);
});
test("versions and paging reject unsafe values; filters retain literal search terms",()=>{
 assert.equal(customerVersion("1"),1);
 for(const invalid of ["0","-1","1.5","1e3","2147483647",null,3])assert.equal(customerVersion(invalid),null);
 const query=customerQuery({q:"  фирма % _ &  ",kind:"company",status:"archived",page:"2"},15);
 assert.equal(query.q,"фирма % _ &");
 assert.equal(query.offset,15);
 assert.match(customerListHref(query,3),/status=archived/);
 assert.equal(new URL(customerListHref(query,3),"https://example.test").searchParams.get("q"),query.q);
 assert.equal(customerQuery({page:"-2",kind:"other",status:"other"},15).page,1);
 assert.equal(customerQuery({page:"999999"},50).offset,100000);
 assert.ok(customerError("23505").includes("архива"));
 assert.ok(customerError("40001").includes("друг служител"));
});
test("all private customer read and write entry points require the same verified staff access",async()=>{
 const paths=["page.tsx","new/page.tsx","[customerId]/page.tsx","actions.ts"];
 for(const path of paths){
   const code=await file("src/app/admin/workspace/customers/"+path);
   assert.match(code,/requireStaffPage\(CUSTOMER_PERMISSION\)/);
   assert.doesNotMatch(code,/createService|service_role|SUPABASE_SERVICE/i);
 }
 const act=await file("src/app/admin/workspace/customers/actions.ts");
 assert.equal((act.match(/requireStaffPage\(CUSTOMER_PERMISSION\)/g)??[]).length,3);
 assert.match(act,/staff\.roles\.includes\("owner"\)/);
 assert.match(act,/admin_v40_customer_delete/);
 assert.match(act,/customerVersion/);
 assert.match(act,/internationalFromForm/);
 assert.match(act,/admin_v40_customer_save/);
 assert.match(act,/admin_v40_customer_archive/);
});
test("database migration keeps the registry private and exposes only guarded authenticated RPCs",async()=>{
 const sql=await file("docs/database-review/20261217001100_adm_v40_customers.sql");
 assert.match(sql,/ALTER TABLE private\.adm_v40_customers ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON TABLE private\.adm_v40_customers FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/coalesce\(auth\.jwt\(\)->>'aal',''\)='aal2'/);
 assert.match(sql,/private\.has_role\('owner'\) OR private\.has_role\('admin'\)/);
 const publicRpcs=sql.split("CREATE FUNCTION public.").slice(1);
 assert.equal(publicRpcs.length,6);
 for(const fn of publicRpcs){
   assert.match(fn,/SECURITY DEFINER SET search_path=pg_catalog,private,auth,public/);
   assert.match(fn,/IF NOT private\.adm_v40_customer_allowed\(\) THEN/);
 }
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.admin_v40_customer_list[\s\S]+ TO authenticated;/);
 assert.doesNotMatch(sql,/GRANT (?:ALL|SELECT|INSERT|UPDATE|DELETE) ON TABLE/);
 assert.doesNotMatch(sql,/GRANT EXECUTE[\s\S]* TO (?:anon|service_role);/);
});
test("duplicate registration and version conflicts are enforced in the database with atomic audit writes",async()=>{
 const sql=await file("docs/database-review/20261217001100_adm_v40_customers.sql");
 assert.match(sql,/CREATE UNIQUE INDEX adm_v40_customer_registration_unique/);
 assert.match(sql,/WHERE kind='company' AND registration<>''/);
 assert.match(sql,/c\.version=p_version AND NOT c\.archived FOR UPDATE/);
 assert.match(sql,/version=p_version AND archived IS DISTINCT FROM p_archived/);
 assert.match(sql,/ERRCODE='40001'/);
 assert.match(sql,/LOCK TABLE private\.profiles,private\.user_roles IN SHARE MODE/);
 assert.match(sql,/INSERT INTO private\.audit_events/);
 assert.match(sql,/customer_created/);
 assert.match(sql,/customer_restored/);
 assert.doesNotMatch(sql,/DELETE FROM private\.adm_v40_customers/);
 assert.match(sql,/jsonb_array_length\(p_data->'contacts'\)>5/);
 assert.match(sql,/NOT private\.is_super_admin_identity\(p\.user_id\)/);
});
test("list uses bounded literal search and detail keeps compact sections with preserved form state",async()=>{
 const sql=await file("docs/database-review/20261217001100_adm_v40_customers.sql");
 assert.match(sql,/strpos\(lower/);
 assert.match(sql,/OFFSET p_offset LIMIT p_limit/);
 const list=await file("src/app/admin/workspace/customers/page.tsx");
 const form=await file("src/app/admin/workspace/customers/customer-form.tsx");
 const detail=await file("src/app/admin/workspace/customers/[customerId]/page.tsx");
 assert.match(list,/limit\+1/);
 assert.match(list,/DataTable/);
 assert.match(form,/useActionState/);
 assert.match(form,/useState<InternationalCustomer>/);
 assert.match(form,/<details/);
 assert.match(detail,/row\.archived\?/);
 assert.match(detail,/ConfirmForm/);
 assert.match(detail,/admin_v40_customer_history/);
});
