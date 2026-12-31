import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url);
function load(path,dependencies={},globals={}){
 const source=readFileSync(new URL(path,import.meta.url),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports={};
 runInNewContext(js,{exports,URL,Event,...globals,require:name=>{
  if(name in dependencies)return dependencies[name];
  throw Error("Unexpected dependency "+name);
 }});
 return exports;
}
test("contact links and recipients follow CMS settings",()=>{
 const {contactRecipient,telephoneHref}=load("../src/lib/site-contact-presentation.ts");
 const contacts={officeEmail:"office@example.test",serviceEmail:"service@example.test"};
 assert.equal(contactRecipient(contacts,"service"),contacts.serviceEmail);
 for(const department of ["sales","rentals","transport"])assert.equal(contactRecipient(contacts,department),contacts.officeEmail);
 assert.equal(telephoneHref("+359 888 123456"),"tel:+359888123456");
});
test("popup fits actual measured width and triggers use exact stable keys",()=>{
 const {clampPopupLeft,findWindowTrigger}=load("../src/lib/admin/window-identity.ts");
 assert.equal(clampPopupLeft(700,330,900),562);
 assert.equal(clampPopupLeft(12,304,320),8);
 const button=(key,disabled,visible)=>({getAttribute:()=>key,disabled,getClientRects:()=>visible?[{}]:[]});
 const hidden=button("staff:2",false,false),denied=button("staff:2",true,true),one=button("staff:1",false,true),two=button("staff:2",false,true);
 const root={querySelectorAll:()=>[hidden,denied,one,two]};
 assert.equal(findWindowTrigger(root,"staff:2"),two);
 assert.equal(findWindowTrigger(root,"staff:3"),undefined);
});
test("module permissions fail closed and retain individual denies",async()=>{
 const permissions=load("../src/lib/admin/permissions.ts");
 const model=load("../src/app/admin/staff/site-access-model.ts");
 const {siteModuleAccess}=load("../src/app/admin/staff/site-access-check.tsx",{
  "server-only":{},"next/navigation":{redirect:()=>{throw Error("redirect");}},
  "@/lib/admin/permissions":permissions,"./site-access-model":model,"react/jsx-runtime":require("react/jsx-runtime")
 });
 const staff=(roles,allowed)=>({roles,client:{rpc:async(_,args)=>({data:allowed.includes(args.p_key),error:null})}});
 const denied=await siteModuleAccess(staff(["owner"],["site.hero.edit"]),"hero");
 assert.equal(denied.read,false);assert.equal(denied.edit,false);
 const read=await siteModuleAccess(staff(["editor"],["site.hero.read"]),"hero");
 assert.equal(read.read,true);assert.equal(read.edit,false);
 const edit=await siteModuleAccess(staff(["editor"],["site.hero.read","site.hero.edit"]),"hero");
 assert.equal(edit.edit,true);assert.equal(edit.publish,false);
 const roleDenied=await siteModuleAccess(staff(["employee"],["site.hero.read","site.hero.edit","site.hero.publish"]),"hero");
 assert.equal(roleDenied.edit,false);assert.equal(roleDenied.publish,false);
 const failure=await siteModuleAccess({roles:["owner"],client:{rpc:async()=>{throw Error("offline");}}},"holiday");
 assert.equal(failure.read,false);assert.equal(failure.publish,false);
});
test("window records restore by key even when labels match",()=>{
 const storage=new Map();
 const sessionStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const {saveWindow,readWindows,restoreLocal}=load("../src/lib/admin/window-session.ts",{},{
  sessionStorage,location:{pathname:"/admin/test",search:""},window:{dispatchEvent:()=>true},
  HTMLInputElement:class {}
 });
 const dialog={querySelectorAll:()=>[],dataset:{},getBoundingClientRect:()=>({left:1,top:2,width:400,height:300})};
 let restored=0;
 saveWindow(dialog,"Same title",{windowKey:"record:1"},()=>{restored++;return true;});
 saveWindow(dialog,"Same title",{windowKey:"record:2"},()=>{restored+=10;return true;});
 assert.equal(readWindows().length,2);
 assert.equal(restoreLocal("/admin/test|record:2"),true);
 assert.equal(restored,10);assert.equal(readWindows().length,1);
});
