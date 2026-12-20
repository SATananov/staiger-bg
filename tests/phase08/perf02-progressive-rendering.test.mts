import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Locale } from "../../src/config/locales.ts";
import type { CloudCatalog, CloudOffer } from "../../src/services/cloud-catalog/model.ts";
import type { MachineImage } from "../../src/types/equipment.ts";
import { cloudCategories, hydrateCloudCategories, hydrateCloudHome, hydrateCloudOffers, selectCloudOffers } from "../../src/services/cloud-catalog/ui-model.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
function fixture(): CloudCatalog {
  const categories: CloudCatalog["categories"] = [], offers: CloudOffer[] = [];
  for (const [k, kind] of (["sales", "rentals"] as const).entries()) {
    for (let i=0;i<5;i++) {
      const categoryId=id(100+k*10+i);
      categories.push({id:categoryId,kind,slug:`${kind}-${i}`,name:`Category ${kind} ${i}`});
      for (let j=0;j<3;j++) {
        const n=200+k*100+i*3+j;
        offers.push({code:`offer-${n}`,machineId:id(n+400),machine:{id:id(n),slug:id(n),kind,categoryId,title:`Offer ${n}`,specifications:[],images:[],documents:[]}});
      }
    }
  }
  return {categories,offers};
}
const media = (offer: CloudOffer): MachineImage[] => {
  // First category candidate has no photo; representative selection must continue.
  if (offer.machine.id === id(200) || offer.machine.id === id(300)) return [];
  return [{src:`/api/public-catalog-media/${offer.machine.id}/${id(900)}`,alt:offer.machine.title,variant:"studio",width:800,height:600}];
};
async function serial(catalog: CloudCatalog, locale: Locale) {
  const read = async (offer: CloudOffer) => media(offer);
  const sales=await hydrateCloudCategories(catalog,cloudCategories(catalog,"sales"),read);
  const rentals=await hydrateCloudCategories(catalog,cloudCategories(catalog,"rentals"),read);
  const featuredMachines=await hydrateCloudOffers([
    ...selectCloudOffers(catalog,"sales",undefined,"","",locale).slice(0,4),
    ...selectCloudOffers(catalog,"rentals",undefined,"","",locale).slice(0,4),
  ],read);
  return {sales,rentals,featuredMachines};
}

test("PERF-02 parallel home hydration preserves all four locales, listing order, featured count and exact cover selection", async () => {
  for (const locale of ["bg","en","el","sr"] as const) {
    const catalog=fixture(), before=JSON.stringify(catalog);
    const result=await hydrateCloudHome(catalog,locale,async offer=>media(offer));
    assert.deepEqual(result,await serial(catalog,locale));
    assert.equal(result.featuredMachines.length,8);
    assert.equal(result.sales[0].gallery?.[0].src,`/api/public-catalog-media/${id(201)}/${id(900)}`);
    assert.equal(result.rentals[0].gallery?.[0].src,`/api/public-catalog-media/${id(301)}/${id(900)}`);
    assert.equal(JSON.stringify(catalog),before);
  }
});
test("PERF-02 all groups share six active gallery slots and reuse overlapping listing reads", async () => {
  let active=0, peak=0;
  const calls=new Map<string,number>();
  const catalog=fixture();
  const result=await hydrateCloudHome(catalog,"bg",async offer=>{
    calls.set(offer.machine.id,(calls.get(offer.machine.id)??0)+1);
    active++; peak=Math.max(peak,active);
    await new Promise<void>(resolve=>setImmediate(resolve));
    active--;
    return media(offer);
  });
  assert.deepEqual(result,await serial(catalog,"bg"));
  assert.equal(peak,6);
  assert.equal(active,0);
  assert.ok(calls.size>6);
  for (const count of calls.values()) assert.equal(count,1);
  // Both of these listings belong to a cover selection and a featured card.
  assert.equal(calls.get(id(201)),1);
  assert.equal(calls.get(id(301)),1);
});
test("PERF-02 subsequent homes obtain fresh gallery data and empty cloud never asks for demo data", async () => {
  const catalog=fixture(), calls=new Map<string,number>();
  const read=async (offer:CloudOffer)=>{
    calls.set(offer.machine.id,(calls.get(offer.machine.id)??0)+1);return media(offer);
  };
  await hydrateCloudHome(catalog,"en",read);
  await hydrateCloudHome(catalog,"en",read);
  for (const count of calls.values()) assert.equal(count,2);
  assert.deepEqual(await hydrateCloudHome({categories:[],offers:[]},"en",async()=>{throw Error("unexpected");}),{sales:[],rentals:[],featuredMachines:[]});
});
test("PERF-02 gallery failure rejects the home load instead of mixing in local or draft offers", async () => {
  await assert.rejects(hydrateCloudHome(fixture(),"en",async offer=>{
    if (offer.machine.id===id(201)) throw Error("gallery unavailable");
    return media(offer);
  }),/gallery unavailable/);
});
test("PERF-02 hero and catalogue headings are outside deferred data boundaries; details retain notFound gates", () => {
  const pages=readFileSync("src/components/pages.tsx","utf8");
  const home=pages.split("export function HomePage(")[1].split("async function CatalogPageContent(")[0];
  const catalog=pages.split("export function CatalogPage(")[1].split("export async function CategoryPage(")[0];
  assert.ok(home.indexOf("<HeroSlider locale={locale}/>")>=0);
  assert.ok(home.indexOf("<HeroSlider locale={locale}/>")<home.indexOf("<Suspense"));
  assert.match(home,/<HomePageContent locale=\{locale\}\/\><\/Suspense>/);
  assert.doesNotMatch(home,/await |readEnabledCloudCatalog|readCloudOfferGallery/);
  assert.ok(catalog.indexOf("<SectionHeading level=\"h1\"")>=0);
  assert.ok(catalog.indexOf("<SectionHeading level=\"h1\"")<catalog.indexOf("<Suspense"));
  assert.match(catalog,/<CatalogPageContent locale=\{locale\} kind=\{kind\} query=\{query\}\/\><\/Suspense>/);
  assert.doesNotMatch(catalog,/await |readEnabledCloudCatalog|readCloudOfferGallery/);
  assert.match(pages,/if\(!category\)notFound\(\)/);
  assert.match(pages,/if\(\(snapshot\|\|cloud\)&&!machine\)notFound\(\)/);
  const homeContent=pages.split("async function HomePageContent(")[1].split("export function HomePage(")[0];
  assert.match(homeContent,/snapshot=cloud\?null:await readLegacyCatalog\(\)/);
  assert.match(homeContent,/const featured=snapshot\?/);
  assert.match(homeContent,/const featuredMachines=cloud\?\[\.\.\.selectCloudOffers\(cloud,"sales"[^]*?selectCloudOffers\(cloud,"rentals"[^]*?\]\.map\(o=>o\.machine\):featured\.map/);
  assert.match(homeContent,/cloud\?<DeferredCloudCategories categories=\{rentals\} candidates=\{homeCoverCandidates\(cloudCoverCandidates\(cloud,rentals\),rentals\)\}/);
  assert.match(homeContent,/cloud\?<DeferredCloudCategories categories=\{sales\} candidates=\{homeCoverCandidates\(cloudCoverCandidates\(cloud,sales\),sales\)\}/);
  assert.match(homeContent,/cloud\?<DeferredCloudMachines machines=\{featuredMachines\}/);
  assert.doesNotMatch(homeContent,/await (?:hydrateCloudHome|readCloudOfferGallery)\(/);
  assert.match(pages,/function CatalogLoading[^]*?role="status"[^]*?aria-hidden="true"/);
  assert.match(pages,/bg: "Зареждане на каталога…",\s*en: "Loading the catalogue…",\s*el: "Φόρτωση καταλόγου…",\s*sr: "Učitavanje kataloga…"/);
  const css=readFileSync("src/app/globals.css","utf8");
  assert.match(css,/#main-content \.catalog-loading__card\{/);
});
