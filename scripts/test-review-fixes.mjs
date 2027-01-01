import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createRequire} from "node:module";
import ts from "typescript";
const require=createRequire(import.meta.url);
test("floating windows fit between measured bars after viewport changes",()=>{
 const {calculateFloatingArea}=load("../src/lib/admin/floating-dialog.ts",{"./window-session":{}});
 for(const [width,height,header,dock] of [[1440,900,72,866],[800,600,72,566],[390,700,72,666],[900,500,96,450]]){
  const area=calculateFloatingArea(width,height,header,dock);
  assert.ok(area.left>=0 && area.left+area.width<=width);
  assert.ok(area.top>=header && area.top+area.height<=dock);
  assert.ok(area.width>0 && area.height>0);
 }
});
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

test("gallery previews use only ready images from the supplied machine",()=>{
 const {buildGalleryPreviewItems,moveGalleryIndex}=load("../src/app/admin/workspace/machines/gallery-preview-items.ts");
 const images=Array.from({length:8},(_,i)=>({media_id:"photo"+i,alt_text_by_locale:{},asset:{original_filename:"p"+i,ingest_recovery_status:"ready",processing_status:"review"}}));
 images.push({media_id:"unavailable",alt_text_by_locale:{},asset:{ingest_recovery_status:"pending",processing_status:"ready"}});
 const items=buildGalleryPreviewItems(images,"machine-A","A");
 assert.equal(items.length,8);
 assert.ok(items.every(item=>item.src.includes("machineId=machine-A&")));
 assert.equal(items[7].id,"photo7");
 assert.equal(moveGalleryIndex(0,1,items.length),1);
 assert.equal(moveGalleryIndex(1,-1,items.length),0);
 assert.equal(moveGalleryIndex(7,1,items.length),7);
 assert.equal(moveGalleryIndex(0,1,1),0);
 assert.equal(moveGalleryIndex(0,-1,1),0);
});

test("cloud failures stay distinct from disabled and genuinely empty catalogues", async () => {
  const env = {STAIGER_CLOUD_PUBLIC_CATALOG:"1"};
  const empty = {categories:[],offers:[]};
  const fail = async () => { throw Error("503"); };
  const server = {loadCloudPublicCatalog:fail,loadCloudPublicNavigation:fail};
  const api = load("../src/services/cloud-catalog/ui-server.ts",{
    "server-only":{},react:{cache:fn=>fn},"next/server":{connection:async()=>{}},
    "@/lib/supabase/config":{},"./server":server,"./reader":{},"./media-contract":{},
    "./ui-model":{cloudCatalogEnabled:value=>value==="1"}
  },{process:{env}});
  assert.equal(await api.readEnabledCloudNavigation("bg"),"unavailable");
  assert.equal(await api.readEnabledCloudCatalog("bg"),"unavailable");
  server.loadCloudPublicCatalog=async()=>empty;
  assert.equal(await api.readEnabledCloudCatalog("bg"),empty);
  env.STAIGER_CLOUD_PUBLIC_CATALOG="0";
  assert.equal(await api.readEnabledCloudCatalog("bg"),null);
});

test("rental enquiry links back to the same listing in each language and handles outages", async () => {
  const listingId="11111111-1111-4111-8111-000000000001";
  const machine={id:listingId,kind:"rentals",title:"Test"};
  const cloud={readEnabledCloudCatalog:async()=>({offers:[{machine}]})};
  const locales=load("../src/config/locales.ts");
  const unavailable=()=>null;
  const {default:page}=load("../src/app/[locale]/rentals/request/[listingId]/page.tsx",{
    "react/jsx-runtime":require("react/jsx-runtime"),"next/link":{default:"a"},
    "next/navigation":{notFound:()=>{throw Error("404")}},
    "@/config/locales":locales,"@/lib/routes":load("../src/lib/routes.ts"),
    "@/lib/rental-requests/model":load("../src/lib/rental-requests/model.ts"),
    "@/services/equipment-selection":load("../src/services/equipment-selection.ts"),
    "@/services/cloud-catalog/ui-server":cloud,
    "@/services/cloud-catalog/ui-model":{findCloudOffer:catalog=>catalog.offers[0]},
    "@/components/catalog/catalog-results-state":{CatalogUnavailable:unavailable},
    "@/components/requests/rental-request-form":{RentalRequestForm:()=>null},
    "@/components/requests/rental-request-copy":load("../src/components/requests/rental-request-copy.ts")
  });
  const render=locale=>page({params:Promise.resolve({locale,listingId})});
  for(const locale of locales.locales){
    const tree=await render(locale);
    assert.equal(tree.props.children.props.children[0].props.href,"/"+locale+"/rentals/specifications/"+listingId);
  }
  cloud.readEnabledCloudCatalog=async()=>"unavailable";
  assert.equal((await render("bg")).type,unavailable);
  cloud.readEnabledCloudCatalog=async()=>({offers:[]});
  await assert.rejects(render("bg"),/404/);
});

for (const path of ["documents/[versionId]","machines/[machineId]/documents/[versionId]"]) {
  test(path+" serves Unicode PDF names and denies access before reading storage", async () => {
    const id="11111111-1111-4111-8111-000000000001";
    let name, downloads=0, allowed=true;
    const client={rpc:async()=>({data:allowed?[{bucket_id:"machine-documents",storage_bucket:"machine-documents",
      original_filename:name,byte_size:4}]:null})};
    const storage={from:()=>({download:async()=>{downloads++;return {data:new Blob(["%PDF"])};}})};
    const {GET}=load("../src/app/api/admin/"+path+"/route.ts",{
      "next/server":require("next/server"),
      "@/lib/admin/access":{requireRequestAccess:async()=>({ok:true,context:{client}})},
      "@/lib/supabase/service":{createSupabaseServiceClient:()=>({storage})},
      "@/lib/admin/pdf-disposition":load("../src/lib/admin/pdf-disposition.ts")
    },{Response});
    const get=preview=>GET({nextUrl:new URL("http://localhost/?preview="+preview)},
      {params:Promise.resolve({machineId:id,versionId:id})});
    for(name of ["manual.pdf","Инструкция.pdf","Οδηγίες.pdf","Uputstvo (č) 100%.pdf"]){
      for(const preview of [0,1]){
        const response=await get(preview);
        assert.equal(response.status,200);
        const header=response.headers.get("content-disposition");
        assert.ok(header.startsWith(preview?"inline;":"attachment;"));
        assert.match(header,/; filename="[ -~]+"; filename\*=UTF-8''/);
        assert.equal(decodeURIComponent(header.split("UTF-8''")[1]),name);
        assert.equal(await response.text(),"%PDF");
      }
    }
    allowed=false;
    assert.equal((await get(1)).status,404);
    assert.equal(downloads,8);
  });
}
