import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectPublicGallery,resolvePublicCatalogMedia,publicCatalogMediaPath} from "../../src/services/cloud-catalog/media-contract.ts";
const listing="11111111-1111-4111-8111-111111111111",asset="22222222-2222-4222-8222-222222222222",thumb="33333333-3333-4333-8333-333333333333",link="44444444-4444-4444-8444-444444444444";
const origin="https://example.supabase.co",key="one/two/main-123.webp";
const row={link_id:link,asset_id:asset,thumbnail_id:thumb,variant:"main",width_px:1280,height_px:800};
const object={asset_id:asset,bucket_id:"machine-images",object_key:key};
const signed=`${origin}/storage/v1/object/sign/machine-images/${key}?token=fixture`;
const sql=readFileSync(new URL("../../docs/database-review/20261216000300_hf15_2a_public_catalog_media.sql",import.meta.url),"utf8");
test("gallery maps selected identifiers to listing-scoped image paths, retains dimensions and variant",()=>{
  assert.deepEqual(projectPublicGallery(listing,"Machine",[row]),[{src:publicCatalogMediaPath(listing,asset),thumbnailSrc:publicCatalogMediaPath(listing,thumb),variant:"main",width:1280,height:800,alt:"Machine"}]);
  assert.deepEqual(projectPublicGallery(listing,"Machine",[]),[]);
});
test("gallery rejects originals, duplicate links, invalid dimensions, and unbranded thumbnail on branded output",()=>{
  for(const rows of [[{...row,variant:"original"}],[row,row],[{...row,width_px:0}],[{...row,variant:"branded"}]]) assert.throws(()=>projectPublicGallery(listing,"Machine",rows));
  assert.equal(projectPublicGallery(listing,"Machine",[{...row,variant:"studio",thumbnail_id:asset}])[0].variant,"studio");
});
test("signer receives only exact authorized lookup result and a sixty second lifetime",async()=>{
  let calls=0;
  assert.equal(await resolvePublicCatalogMedia({listingId:listing,assetId:asset,origin,lookup:async(l,a)=>{assert.equal(l,listing);assert.equal(a,asset);return [object];},sign:async(k,t)=>{calls++;assert.equal(k,key);assert.equal(t,60);return signed;}}),signed);
  assert.equal(calls,1);
});
test("missing, ambiguous, wrong asset, wrong bucket, and traversal are denied without signing",async()=>{
  for(const rows of [[],[object,object],[{...object,asset_id:thumb}],[{...object,bucket_id:"media-originals"}],[{...object,object_key:"one/../two.webp"}],[{...object,object_key:"one/%2e%2e/two.webp"}]]) {
    assert.equal(await resolvePublicCatalogMedia({listingId:listing,assetId:asset,origin,lookup:async()=>rows,sign:async()=>{throw Error("must not sign");}}),null);
  }
  assert.equal(await resolvePublicCatalogMedia({listingId:"bad",assetId:asset,origin,lookup:async()=>{throw Error("must not lookup");},sign:async()=>null}),null);
});
test("signed redirect rejects wrong origin, wrong object, absent token",async()=>{
  for(const url of [signed.replace(origin,"https://other.example"),signed.replace(key,"other.webp"),signed.split("?")[0]]) assert.equal(await resolvePublicCatalogMedia({listingId:listing,assetId:asset,origin,lookup:async()=>[object],sign:async()=>url}),null);
});
test("SQL candidate statically gates publication, image approval, machine-scoped variants and grants",()=>{
  for(const condition of ["l.publication_status='published'","m.publication_status='published'","c.publication_status='published'","a.processing_status='ready'","a.review_status='approved'","a.is_public_approved IS TRUE","mm.deleted_at IS NULL","a.source_provenance->>'entity_id'=m.id::text","WHEN 'studio' THEN 3 WHEN 'branded' THEN 2","FROM storage.objects","GRANT EXECUTE ON FUNCTION public.hf15_catalog_media_object(uuid,uuid) TO service_role","GRANT EXECUTE ON FUNCTION public.hf15_catalog_gallery(uuid) TO anon, authenticated"]) assert.ok(sql.includes(condition),condition);
  assert.ok(!/UPDATE\s+public\.|INSERT\s+INTO\s+public\.|DROP\s+POLICY|ALTER\s+TABLE/i.test(sql));
  const wrapper=sql.split("CREATE FUNCTION public.hf15_catalog_gallery(")[1].split("REVOKE ALL")[0];
  assert.ok(!wrapper.includes("object_key")&&!wrapper.includes("storage_key"));
});
