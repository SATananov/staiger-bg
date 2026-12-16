// Explicit local-only export. No DB or Storage mutations. Never run on a public server.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, realpath } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isSafeMachinePhotoCandidate, normalizedMediaRole } from '../src/app/admin/workspace/machines/image-selection.ts';
const ARCHIVE = '3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d';
const code = /^M09-\d+-[RS]$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash = /^[a-f0-9]{64}$/;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const active = r => r.review_status !== 'rejected' && r.publication_status !== 'archived' && !r.deleted_at;
const safeText = (v, max=240) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max) : '';
const sensitive = /serial|\bvin\b|identification|password|token|phone|email|address|owner|plate|\bимейл\b|телефон|сериен|шаси|регистрац|адрес|собственик|парол/i;
const digest = b=>createHash('sha256').update(b).digest('hex');
const validWebp = b=>b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
const index = rows=>new Map(rows.map(r=>[r.id,r]));
const group = (rows,key)=>{const m=new Map();for(const r of rows){const k=r[key];if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;};
export function isLegacyPhoto(row){
  const p=row.source_provenance??{};
  if(!['m09_pilot','phase083_machine_gallery'].includes(p.source)||p.source_archive_sha256!==ARCHIVE||!active(row)||row.variant_name!=='original'||row.media_kind!=='image'||row.storage_bucket!=='media-originals')return false;
  if(typeof p.source_url!=='string'||!p.source_url)return false;
  try {const u=new URL(p.source_url,'https://steiger-bg.com');if(!['http:','https:'].includes(u.protocol)||!['steiger-bg.com','www.steiger-bg.com'].includes(u.hostname)||u.username||u.password||!/^\/upload\/images\/products\//i.test(u.pathname))return false;}catch{return false;}
  return isSafeMachinePhotoCandidate({role:normalizedMediaRole(p),filename:row.original_filename,mimeType:row.mime_type,ingestStatus:row.ingest_recovery_status,processingStatus:row.processing_status});
}
export function validDerivative(r,source){
  if(!r||!active(r)||r.original_asset_id!==source.id||r.media_kind!=='image'||r.storage_bucket!=='machine-images'||r.mime_type!=='image/webp'||!['main','thumbnail'].includes(r.variant_name)||!['review','ready'].includes(r.processing_status)||!hash.test(r.sha256??'')||!uuid.test(r.id??'')||!uuid.test(source.id??''))return false;
  const segments=(r.storage_key??'').split('/');
  return segments.length===4&&uuid.test(segments[0])&&segments[1]===source.id&&segments[2]===r.id&&segments[3]===`${r.variant_name}-${r.sha256}.webp`&&Number.isSafeInteger(Number(r.byte_size))&&Number(r.byte_size)>0&&Number(r.byte_size)<=20*1024*1024;
}
// Only the explicitly selected metadata from the operator's read-only SQL export.
const metadataFields = {
  "listings": [
    "id",
    "machine_id",
    "kind",
    "listing_code",
    "review_status",
    "publication_status",
    "sale_status",
    "rental_status",
    "deleted_at"
  ],
  "machine_translations": [
    "id",
    "machine_id",
    "locale",
    "title",
    "review_status",
    "publication_status"
  ],
  "category_translations": [
    "id",
    "category_id",
    "locale",
    "name",
    "review_status",
    "publication_status"
  ],
  "specification_definitions": [
    "id",
    "stable_key",
    "unit_code",
    "sort_order",
    "review_status"
  ],
  "specification_definition_translations": [
    "id",
    "definition_id",
    "locale",
    "label"
  ],
  "machine_specifications": [
    "id",
    "machine_id",
    "definition_id",
    "text_value",
    "integer_value",
    "decimal_value",
    "boolean_value",
    "enum_value",
    "dimensions_value",
    "value_unit",
    "review_status"
  ]
};
export function parseLegacyMetadata(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||value.schema!==1||value.mode!=='m09-local-metadata'||Object.keys(value).length!==8)throw Error('Invalid metadata export format');
  const result={};
  for(const [table,fields] of Object.entries(metadataFields)){
    const rows=value[table];if(!Array.isArray(rows)||rows.length>100000)throw Error(`Invalid metadata rows: ${table}`);
    const seen=new Set();
    result[table]=rows.map(row=>{
      if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==fields.length||!fields.every(f=>Object.hasOwn(row,f))||!uuid.test(row.id??'')||seen.has(row.id))throw Error(`Invalid metadata row: ${table}`);
      seen.add(row.id);return Object.fromEntries(fields.map(f=>[f,row[f]]));
    });
  }
  if(!result.listings.length||!result.machine_translations.length||!result.category_translations.length)throw Error('Metadata export lacks required catalogue rows');
  return result;
}

async function run(){
  const arg=process.argv[2], metadataPath=process.argv[4];if(!arg||process.argv[3]!=='--local-preview'||!metadataPath)throw Error('Usage: <external preview directory> --local-preview <metadata JSON>');
  const metadataBytes=await readFile(metadataPath);if(metadataBytes.length>16*1024*1024)throw Error('Metadata export exceeds 16 MiB');
  const metadata=parseLegacyMetadata(JSON.parse(metadataBytes.toString('utf8').replace(/^\uFEFF/,'')));
  console.log('PASS: read-only SQL metadata export validated.');
  const root=path.resolve(arg),project=await realpath(process.cwd());
  const rel=path.relative(project,root);if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error('Preview directory must be outside the project.');
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw Error('Missing local Supabase service configuration. No credentials printed.');
  const endpoint=new URL(url);if(endpoint.protocol!=='https:'||!endpoint.hostname.endsWith('.supabase.co')||endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)throw Error('Expected configured Supabase cloud URL.');
  const {createClient}=await import('@supabase/supabase-js');
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  async function rows(table,fields,configure=q=>q,order=['id']){
    const out=[]; for(let offset=0;offset<100000;offset+=500){let q=configure(client.from(table).select(fields));for(const col of order)q=q.order(col);const {data,error}=await q.range(offset,offset+499);if(error||!data)throw Error(`Read failed: ${table} (${error?.code??'unknown'})`);out.push(...data);if(data.length<500)return out;}throw Error(`Read bound exceeded: ${table}`);
  }
  const machines=(await rows('machines','id,catalog_number,category_id,review_status,publication_status,identity_state,deleted_at',q=>q.is('deleted_at',null).like('catalog_number','M09-%'))).filter(r=>active(r)&&code.test(r.catalog_number)&&r.identity_state!=='rejected');
  const ids=new Set(machines.map(m=>m.id));const byMachine=index(machines);
  if(!metadata.listings.some(r=>ids.has(r.machine_id)))throw Error('Metadata export does not match the current M09 catalogue');
  const listings=metadata.listings.filter(r=>ids.has(r.machine_id)&&active(r)&&['sale','rental'].includes(r.kind)&&!['sold','withdrawn'].includes(r.sale_status));
  const mt=group(metadata.machine_translations.filter(r=>r.locale==='bg-BG').filter(active),'machine_id');
  const cats=index((await rows('categories','id,slug,sort_order,review_status,publication_status,deleted_at',q=>q.is('deleted_at',null))).filter(active));
  const ct=group(metadata.category_translations.filter(r=>r.locale==='bg-BG').filter(active),'category_id');
  const defs=index(metadata.specification_definitions);
  const labels=group(metadata.specification_definition_translations.filter(r=>r.locale==='bg-BG'),'definition_id');
  const specs=group(metadata.machine_specifications.filter(r=>ids.has(r.machine_id)&&active(r)),'machine_id');
  const links=group((await rows('machine_media','machine_id,media_id,sort_order,is_main,deleted_at',q=>q.is('deleted_at',null),['machine_id','media_id'])).filter(r=>ids.has(r.machine_id)),'machine_id');
  const assets=await rows('media_assets','id,original_asset_id,media_kind,variant_name,storage_bucket,storage_key,sha256,byte_size,width_px,height_px,mime_type,original_filename,source_provenance,processing_status,ingest_recovery_status,review_status,deleted_at',q=>q.is('deleted_at',null).eq('media_kind','image').in('variant_name',['original','main','thumbnail']));
  const originals=index(assets.filter(isLegacyPhoto));const derivatives=group(assets.filter(r=>r.original_asset_id),'original_asset_id');
  const media=new Map(),reports={machines:machines.length,offers:listings.length,excludedImageLinks:0,missingDerivativeLinks:0,downloadFailures:0,omittedOffers:0,images:0};
  const offers=[];const categories=new Map();
  for(const l of listings){
    const m=byMachine.get(l.machine_id),cat=cats.get(m.category_id),title=safeText(mt.get(m.id)?.[0]?.title),catName=safeText(ct.get(m.category_id)?.[0]?.name);
    if(!cat||!slug.test(cat.slug)||!title||!catName){reports.omittedOffers++;continue;}
    categories.set(cat.slug,{slug:cat.slug,name:catName,sort:Number(cat.sort_order)||0});
    const selected=[];const sorted=[...(links.get(m.id)??[])].sort((a,b)=>Number(b.is_main)-Number(a.is_main)||a.sort_order-b.sort_order||a.media_id.localeCompare(b.media_id));
    for(const link of sorted){const o=originals.get(link.media_id);if(!o){reports.excludedImageLinks++;continue;}const ds=(derivatives.get(o.id)??[]).filter(r=>validDerivative(r,o));const main=ds.find(r=>r.variant_name==='main'),thumb=ds.find(r=>r.variant_name==='thumbnail');if(!main){reports.missingDerivativeLinks++;continue;}for(const d of [main,thumb].filter(Boolean))media.set(d.sha256,d);selected.push({main:main.sha256,thumbnail:thumb?.sha256??main.sha256,width:main.width_px,height:main.height_px});}
    const ss=[];for(const s of specs.get(m.id)??[]){const d=defs.get(s.definition_id),label=safeText(labels.get(s.definition_id)?.[0]?.label,100);if(!d||!active(d)||!label||sensitive.test(`${d.stable_key} ${label}`))continue;const dimensions=s.dimensions_value&&typeof s.dimensions_value==='object'?Object.entries(s.dimensions_value).filter(([k,v])=>['length','width','height'].includes(k)&&v&&typeof v==='object'&&Number.isFinite(Number(v.value))&&typeof v.unit==='string').map(([k,v])=>`${({length:'Дължина',width:'Ширина',height:'Височина'})[k]}: ${v.value} ${v.unit}`).join(' · '):null;const val=s.text_value??s.integer_value??s.decimal_value??s.enum_value??(s.boolean_value==null?null:s.boolean_value?'Да':'Не')??dimensions;const value=safeText(String(val??''),300);if(!value||sensitive.test(value))continue;ss.push({key:d.id,label,value,unit:safeText(s.value_unit??d.unit_code,30)||null,sort:Number(d.sort_order)||0});}
    ss.sort((a,b)=>a.sort-b.sort||a.key.localeCompare(b.key));
    offers.push({id:m.id,code:m.catalog_number,title,category:cat.slug,kind:l.kind==='sale'?'sales':'rentals',images:selected,specifications:ss.map(v=>({key:v.key,label:v.label,value:v.value,unit:v.unit}))});
  }
  console.log('Catalogue selection:',JSON.stringify({machines:machines.length,eligibleListings:listings.length,legacyOriginals:originals.size,visibleOffers:offers.length,eligibleDerivatives:media.size,excludedImageLinks:reports.excludedImageLinks,missingDerivativeLinks:reports.missingDerivativeLinks,omittedOffers:reports.omittedOffers}));
  if(!offers.length||!media.size)throw Error('No eligible legacy offers/images. Preview not created.');
  await mkdir(root,{recursive:true});const resolved=await realpath(root),resolvedRel=path.relative(project,resolved);if(!resolvedRel||(!resolvedRel.startsWith('..'+path.sep)&&resolvedRel!=='..'&&!path.isAbsolute(resolvedRel)))throw Error('Preview resolves inside project.');
  const dir=path.join(resolved,'images');await mkdir(dir,{recursive:true});if(await realpath(dir)!==dir)throw Error('Image directory must not be a symlink.');
  const ok=new Set();let done=0;const items=[...media.values()];
  async function download(d){const dest=path.join(dir,`${d.sha256}.webp`);try{if(await realpath(dest)!==dest)throw Error('Unsafe existing preview image');const old=await readFile(dest);if(old.length===Number(d.byte_size)&&digest(old)===d.sha256&&validWebp(old)){ok.add(d.sha256);return;}throw Error('Existing preview image has wrong digest');}catch(e){if(e.code!=='ENOENT')throw e;}
    const {data,error}=await client.storage.from('machine-images').download(d.storage_key);if(error||!data)throw Error('Storage read failed');const b=Buffer.from(await data.arrayBuffer());if(b.length!==Number(d.byte_size)||digest(b)!==d.sha256||!validWebp(b))throw Error('Storage digest/size/type mismatch');await writeFile(dest,b,{flag:"wx"});ok.add(d.sha256);
  }
  // Deliberately sequential: low memory, no AI, and resumable verified files.
  for(const d of items){try{await download(d);}catch{reports.downloadFailures++;}if(++done%100===0||done===items.length)console.log(`Verified ${ok.size}/${done} image files (${items.length} candidates)`);}
  for(const o of offers)o.images=o.images.filter(i=>ok.has(i.main)).map(i=>({...i,thumbnail:ok.has(i.thumbnail)?i.thumbnail:i.main}));
  if(!offers.some(o=>o.images.length))throw Error('No verified photos; preview not created.');
  reports.images=ok.size;reports.visibleOffers=offers.length;reports.offersWithImages=offers.filter(o=>o.images.length).length;
  offers.sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true})||a.kind.localeCompare(b.kind));
  const snapshot={schema:1,mode:'local-legacy-preview',createdAt:new Date().toISOString(),categories:[...categories.values()].sort((a,b)=>a.sort-b.sort||a.slug.localeCompare(b.slug)),offers};
  const tmp=path.join(resolved,'catalog.next.json');await writeFile(tmp,JSON.stringify(snapshot),'utf8');await rename(tmp,path.join(resolved,'catalog.json'));
  await writeFile(path.join(resolved,'report.json'),JSON.stringify(reports,null,2));console.log(JSON.stringify(reports,null,2));console.log('PASS: local preview only; no Supabase writes.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error(`STOP: ${e instanceof Error?e.message:'Unknown error'}`);process.exitCode=1;});
