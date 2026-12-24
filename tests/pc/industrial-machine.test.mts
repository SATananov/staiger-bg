import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import type {Machine,MachineSpecification,MachineImage} from "../../src/types/equipment.ts";
import {highlightMachineSpecifications,publicMachineImages,relatedCatalogMachines,machineEnquiryHref,machineExperienceCopy,publicMachineDocuments} from "../../src/services/industrial-machine.ts";
const source=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const machine=(id:string,kind:Machine["kind"]="rentals",categoryId="scissor"):Machine=>({id,slug:id,title:"NPD 14.5 Дизел",kind,categoryId,specifications:[],images:[],documents:[]});
test("key specifications prefer actual capacity and working height, preserve values and units including zero",()=>{
 const specs:MachineSpecification[]=[{key:"length",label:"Length",value:4.35,unit:"m"},{key:"missing",label:"Missing",value:null},{key:"4x4",label:"4x4",value:"Да"},{key:"load_capacity",label:"Товароподемност",value:400,unit:"kg"},{key:"maximum_working_height",label:"Макс. работна височина",value:"14.5",unit:"m"},{key:"blank",label:"Blank",value:""}];
 const before=JSON.stringify(specs);
 const selected=highlightMachineSpecifications(specs);
 assert.deepEqual(selected.map(s=>s.key),["maximum_working_height","load_capacity","length","4x4"]);
 assert.equal(selected[0].value,"14.5");
 assert.equal(selected[1].unit,"kg");
 assert.equal(JSON.stringify(specs),before);
 assert.equal(highlightMachineSpecifications([{key:"a",label:"Zero",value:0}])[0].value,0);
 assert.deepEqual(highlightMachineSpecifications([]),[]);
});
test("official logo fallback: no marketing artwork or demonstration records; real media order retained",()=>{
 const real:MachineImage={src:"/api/public-catalog-media/approved",alt:"Real",variant:"studio"};
 const legacy:MachineImage={src:"/api/legacy-catalog-image/approved",alt:"Technical drawing",variant:"legacy"};
 const demo:MachineImage={src:"/images/demo/categories/cranes-v2.webp",alt:"Marketing"};
 assert.deepEqual(publicMachineImages(machine("a"),[demo,legacy,real,{...legacy,demo:true}]),[legacy,real]);
 assert.deepEqual(publicMachineImages({...machine("a"),isDemonstration:true},[real]),[]);
 assert.deepEqual(publicMachineImages(machine("a"),[]),[]);
});
test("related machines are same category and kind only, bounded, exclude self and demo, deduplicated",()=>{
 const current=machine("current");
 const all=[current,machine("sale","sales"),machine("other","rentals","crane"),machine("a"),machine("a"),{...machine("demo"),isDemonstration:true},machine("b"),machine("c"),machine("d")];
 const before=JSON.stringify(all);
 assert.deepEqual(relatedCatalogMachines(current,all).map(m=>m.id),["a","b","c"]);
 assert.deepEqual(relatedCatalogMachines(current,[current]),[]);
 assert.equal(JSON.stringify(all),before);
});
test("email enquiry opens a draft for actual title, kind and reference; subject cannot inject headers",()=>{
 for(const locale of ["bg","en","el","sr"] as const){
  const current={...machine("listing"),title:"C2 & 4x4\r\nBcc: other@example.com"};
  const href=machineEnquiryHref(locale,current,"M09-42-R","office@steiger-bg.com");
  const parsed=new URL(href);
  assert.equal(parsed.protocol,"mailto:");
  assert.equal(parsed.pathname,"office@steiger-bg.com");
  assert.deepEqual([...parsed.searchParams.keys()],["subject","body"]);
  assert.doesNotMatch(parsed.searchParams.get("subject")!,/[\r\n]/);
  assert.match(parsed.searchParams.get("body")!,/M09-42-R/);
  assert.ok(parsed.searchParams.get("body")!.includes(machineExperienceCopy[locale].rentals));
  assert.ok(new URL(machineEnquiryHref(locale,current,undefined,"office@steiger-bg.com")).searchParams.get("body")!.includes("listing"));
 }
});
test("documents are only existing usable links from the public machine model, no synthesized assets",()=>{
 const yes={title:"Manual",href:"/documents/manual.pdf"};
 const external={title:"Public brochure",href:"https://example.com/public.pdf"};
 assert.deepEqual(publicMachineDocuments([yes,yes,external,{title:"bad",href:"javascript:alert(1)"},{title:"bad",href:"//example.com/file"},{title:"bad",href:"/\\example.com/file"},{title:"bad",href:"https://u:p@example.com/file"},{title:"",href:"/blank.pdf"}]),[yes,external]);
 assert.deepEqual(publicMachineDocuments([]),[]);
});
test("detail page preserves source and notFound gates, all original gallery controls, deferred related media and complete table",()=>{
 const pages=source("src/components/site/pages.tsx"),detail=source("src/components/catalog/machine-experience.tsx"),css=source("src/components/catalog/machine-experience.module.css");
 assert.match(pages,/if\(\(snapshot\|\|cloud\)&&!machine\)notFound\(\)/);
 assert.match(pages,/await readCloudOfferGallery\(cloudOffer\)/);
 assert.match(pages,/offer\?offerCardMachine\(offer,locale\).images:machine.images/);
 assert.match(pages,/<MachineExperience[^>]*primaryImages=\{primaryImages\}/);
 assert.match(detail,/<VisualMedia[^>]*watermark="auto" className="machine-gallery"/);
 assert.match(detail,/<BrandPlaceholder className="detail-placeholder"/);
 assert.match(detail,/<SpecificationTable specifications=\{machine.specifications\}/);
 assert.match(detail,/href=\{enquiry\}/);
 assert.match(detail,/machine.kind==="sales"\?contacts.salesPhone:contacts.rentalsPhone/);
 assert.match(detail,/<DeferredCloudMachines machines=\{related\}/);
 assert.match(detail,/documents.length>0/);
 assert.doesNotMatch(detail,/admin\/|service.role|supabase/);
 assert.match(css,/object-fit:contain/);
 assert.match(css,/@media\(max-width:800px\)/);
 assert.match(css,/prefers-reduced-motion:no-preference/);
});
