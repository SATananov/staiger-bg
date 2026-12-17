// HF16.4 acceptance: anonymous GET only; run AFTER real release, from project root.
// Checks every gallery association, four locales, logo-only count and sample local pages.
import { readFile } from "node:fs/promises"; import { createHash } from "node:crypto";
import { createAnonymousCatalogReader, readCloudCatalog, createAnonymousGalleryReader } from "../src/services/cloud-catalog/reader.ts";
import { projectPublicGallery } from "../src/services/cloud-catalog/media-contract.ts";
const check=(condition,label)=>{if(!condition)throw Error(label);};
const pilotId="b79810e3-ec76-45e5-84a5-1bb7430b6e2e";
const draftIds=["28f2c1df-f1a3-492d-ac35-48e076a84d50","3a1c5904-b43b-4214-8733-92636138fe54"]; const smkId="fd36f858-3ce0-4cfc-ab63-9ab6919c86c1";
const pilotCover="1bcd9d94-7177-4038-84d8-8771da5439e5";
let step="project";
try {
  check(JSON.parse(await readFile("package.json","utf8")).name==="staiger-bg","Wrong working directory");
  const config={url:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY};
  check(config.url&&config.key,"Missing public config");
  const read=createAnonymousCatalogReader(config), gallery=createAnonymousGalleryReader(config);
  const catalogs=new Map();
  let reference="";
  for(const locale of ["bg","en","el","sr"]){
    step="catalog "+locale;
    const catalog=await readCloudCatalog(read,locale);
    const sales=catalog.offers.filter(o=>o.machine.kind==="sales").length, rentals=catalog.offers.filter(o=>o.machine.kind==="rentals").length;
    check(sales===131&&rentals===163,"Unexpected public offer counts");
    check(new Set(catalog.offers.map(o=>o.machineId)).size===294,"Unexpected unique machines");
    check(new Set(catalog.categories.map(c=>c.id)).size===17,"Unexpected categories");
    check(catalog.offers.reduce((n,o)=>n+o.machine.specifications.length,0)===1807,"Unexpected translated specifications");
    const keys=catalog.offers.map(o=>o.machine.id+":"+o.code).sort().join(",");
    if(reference)check(keys===reference,"Locale listing identity mismatch");else reference=keys;
    check(catalog.offers.some(o=>o.machine.id===pilotId&&o.code==="M09-786-S"),"Compair absent");
    check(createHash("sha256").update(catalog.offers.map(o=>o.code+":"+o.machine.kind).sort().join(",")).digest("hex")==="f813058edd14987b5444d5b752adff2457b9c4b96714f217d7b4cd0ef63d1c12"&&catalog.offers.every(o=>!draftIds.includes(o.machine.id)),"Exact legacy source scope mismatch");
    catalogs.set(locale,catalog);
    console.log("PASS",locale,"— 131 sales, 163 rentals, 17 categories, 1807 specs");
  }
  step="anonymous galleries";
  const bg=catalogs.get("bg"), rows=new Map(), assetIds=new Set(), links=new Set();
  let total=0, logoOnly=0;
  for(let i=0;i<bg.offers.length;i+=6){
    await Promise.all(bg.offers.slice(i,i+6).map(async o=>{
      const g=await gallery(o.machine.id);
      check(Array.isArray(g),"Invalid gallery shape");
      const projected=projectPublicGallery(o.machine.id,o.machine.title,g);
      check(projected.length===g.length,"Gallery UI projection dropped a row");
      rows.set(o.machine.id,g);
      if(!g.length)logoOnly++;
      total+=g.length;
      for(const img of g){
        check(img.variant==="main"&&img.asset_id!==img.thumbnail_id,"Unexpected image family");
        check(!links.has(o.machine.id+":"+img.link_id),"Duplicate gallery link");
        check(!Object.hasOwn(img,"object_key")&&!Object.hasOwn(img,"storage_key")&&!Object.hasOwn(img,"thumbnail_key"),"Exposed storage metadata");
        links.add(o.machine.id+":"+img.link_id);assetIds.add(img.asset_id);assetIds.add(img.thumbnail_id);
      }
    }));
    if((i+6)%60===0)console.log("Gallery progress",Math.min(i+6,bg.offers.length),"/",bg.offers.length);
  }
  check(total===1931&&assetIds.size===3630&&logoOnly===32,"Gallery/derivative/logo counts mismatch");
  check(rows.get(pilotId).length===3&&rows.get(pilotId)[0].asset_id===pilotCover,"Compair gallery changed");
  const smk=bg.offers.find(o=>o.code==="M09-691-R");
  check(smk&&smk.machine.id===smkId&&rows.get(smk.machine.id).length===0,"SMK 40 missing or drawings unexpectedly public");
  for(const draftId of draftIds)check((await gallery(draftId)).length===0,"Draft gallery unexpectedly visible");
  console.log("PASS galleries — 1931 links, 3630 distinct derivatives, 32 logo-only, draft empty");
  step="local UI";
  // No cookies; local server must already be running with cloud catalog enabled.
  const offer=bg.offers.find(o=>o.machine.kind==="rentals"&&rows.get(o.machine.id).length>0);
  check(offer,"No rental with gallery");
  const get=path=>fetch(new URL(path,"http://localhost:3000"),{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(60000)});
  for(const locale of catalogs.keys()){
    step="local UI "+locale;
    const routes=[`/${locale}/sales`,`/${locale}/rentals`,`/${locale}/sales/${pilotId}`,`/${locale}/rentals/specifications/${offer.machine.id}`];
    for(const route of routes){
      const res=await get(route);check(res.status===200,"Public page failed"); const html=await res.text();
      if(route.endsWith(pilotId))check(html.includes(pilotCover)&&html.includes("Compair DLT 0407"),"Pilot detail missing");
      if(route.endsWith(offer.machine.id))check(html.includes(rows.get(offer.machine.id)[0].asset_id),"Rental gallery missing");
    }
    console.log("PASS local list/detail",locale);
  }
  step="sample media";
  const url=`/api/public-catalog-media/${offer.machine.id}/${rows.get(offer.machine.id)[0].asset_id}`;
  const res=await fetch(new URL(url,"http://localhost:3000"),{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(30000)});
  check(res.status===307&&/no-store/i.test(res.headers.get("cache-control")??""),"Expected authorized media redirect");
  const signed=new URL(res.headers.get("location")??"");
  check(signed.origin===new URL(config.url).origin&&signed.pathname.startsWith("/storage/v1/object/sign/machine-images/")&&signed.searchParams.has("token"),"Media redirect scope invalid");
  const bytes=await fetch(signed,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
  const body=Buffer.from(await bytes.arrayBuffer());
  check(bytes.ok&&/image\/webp/i.test(bytes.headers.get("content-type")??"")&&body.subarray(0,4).toString()==="RIFF"&&body.subarray(8,12).toString()==="WEBP","Invalid WebP delivery");
  for(const draftId of [...draftIds,smkId]) { const deny=await fetch(new URL(`/api/public-catalog-media/${draftId}/${pilotCover}`,"http://localhost:3000"),{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(30000)});
  check(deny.status===404&&!deny.headers.get("location"),"Draft or wrong-listing image access not denied"); }
  console.log(JSON.stringify({status:"PASS",locales:4,sales:131,rentals:163,categories:17,public_gallery:total,distinct_derivatives:assetIds.size,logo_only:logoOnly,specifications:1807,public_pages:16,mode:"anonymous-no-cookies-read-only"},null,2));
} catch(error) {
  const safe=error instanceof Error&&!/https?:|token=|apikey|Bearer|sb_(secret|publishable)/i.test(error.message)?error.message:"Request failed; details withheld";
  console.error(JSON.stringify({status:"STOP",step,message:safe},null,2));process.exitCode=1;
}
