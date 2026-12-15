# STAIGER BG - Bulk catalogue migration V1
# Windows PowerShell 7+, Node.js 22+ and the existing Docker Desktop Supabase installation.
# Default: automated inventory, SQL rehearsal, one explicit approval, backup, transfer, COMMIT.
# -SelfTest: offline JS and SQL-generation checks only; no database or network access.
# Secrets are read via masked prompts and passed only through process-scoped environment variables.
# Do not share the evidence directory; it contains private catalogue data and an Auth backup.
[CmdletBinding()]
param([switch]$SelfTest)
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'Use PowerShell 7 (pwsh), not Windows PowerShell 5.1.' }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'STOP: Node.js is required.' }
$nodeVersion = & node -p 'process.versions.node'
if ($LASTEXITCODE -ne 0 -or [int]($nodeVersion -split '\.')[0] -lt 22) { throw 'STOP: Node.js 22 or newer required.' }
if (-not $SelfTest -and -not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'STOP: Docker CLI is required.' }
$mutex = [Threading.Mutex]::new($false,'Local\STAIGER_BG_BULK_MIGRATION_V1')
$locked = $false
$temp = Join-Path ([IO.Path]::GetTempPath()) ('staiger-bulk-' + [guid]::NewGuid().ToString('N'))
$secretNames = @('STAIGER_DB_PASSWORD','STAIGER_CLOUD_SECRET')
$previous = @{}
foreach ($name in $secretNames) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
try {
    try { $locked = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'STOP: Another STAIGER bulk migration process is already running.' }
    New-Item -ItemType Directory -Path $temp | Out-Null
    $engine = @'
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import readline from 'node:readline/promises';
import {stdin, stdout} from 'node:process';

const TABLES = [
 ['public','categories','categories'],['public','manufacturers','manufacturers'],
 ['public','category_translations','category_translations'],['public','specification_definitions','specification_definitions'],
 ['public','specification_definition_translations','specification_definition_translations'],['public','machines','machines'],
 ['public','listings','listings'],['public','machine_translations','machine_translations'],['public','listing_translations','listing_translations'],
 ['public','machine_specifications','machine_specifications'],['public','media_assets','media_assets'],['public','category_media','category_media'],
 ['public','machine_media','machine_media'],['public','technical_document_families','technical_document_families'],
 ['public','technical_document_versions','technical_document_versions'],['public','machine_documents','machine_documents'],
 ['public','listing_documents','listing_documents'],['public','technical_document_categories','technical_document_categories'],
 ['private','machine_confidential_details','machine_confidential_details'],['private','phase10_legacy_import_records','legacy_provenance'],
 ['private','phase10_legacy_unresolved_specifications','unresolved_specifications']
];
const MERLO = new Set(['M09-205-S','M09-248-S','M09-332-S','M09-415-S','M09-538-S','M09-539-S']);
const CAP = 800_000_000, DB_CAP = 400_000_000;
const MARKER='d87e2c16-afcb-4fdb-bbcb-9a285feeac7b';
const CONTAINER='supabase_db_staiger-bg-phase08-local';
const CLOUD_URL='https://cysaswnwzocfdtrpukft.supabase.co';
const LOCAL='http://127.0.0.1:56321';
const CONNECTION=['-h','aws-0-eu-west-1.pooler.supabase.com','-p','5432','-U','postgres.cysaswnwzocfdtrpukft','-d','postgres'];
const base=path.join(os.homedir(),'Documents','STAIGER_BG_CLOUD_BACKUPS','M13_6A_QUOTA_PLAN_20261215_124245');
const work=path.join(base,'BULK_MIGRATION_V1');
const statePath=path.join(work,'state.json');
const sqlTemplate=fs.readFileSync(new URL('./import.sql',import.meta.url),'utf8');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex').toUpperCase();
const b64=x=>Buffer.from(JSON.stringify(x),'utf8').toString('base64');
const json= f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const ensure=(x,msg)=>{if(!x)throw new Error(msg)};
const uuid=x=>typeof x==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const digest=x=>typeof x==='string' && /^[a-f0-9]{64}$/i.test(x);
const bytes=x=>{const n=Number(x);ensure(x!==null && x!==undefined && x!=='' && Number.isSafeInteger(n)&&n>=0,'Invalid byte size');return n};
const key=x=>`${x.bucket}/${x.storage_key}`;
const same=(a,b)=>a.asset_id===b.asset_id&&key(a)===key(b)&&a.bytes===b.bytes&&a.sha256.toLowerCase()===b.sha256.toLowerCase();
const sqlJson=x=>`convert_from(decode('${b64(x)}','base64'),'UTF8')::jsonb`;
const nonce=()=>crypto.randomUUID().replaceAll('-','');
const esc=x=>`'${String(x).replaceAll("'","''")}'`;
const array=x=>{ensure(Array.isArray(x),'Expected JSON array');return x};
const hexJson=x=>{ensure(/^[0-9a-f]+$/.test(x)&&x.length%2===0,'Invalid database HEX');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(x,'hex')))};
const fingerprintSQL=()=>`md5(concat_ws('|',${[...TABLES,['private','media_branding_operations']].map(([s,t])=>`(SELECT md5(COALESCE(jsonb_agg(to_jsonb(z) ORDER BY to_jsonb(z)::text),'[]'::jsonb)::text) FROM ${s}.${t} z)`).join(',')}))`;
function writeJSON(f,x){const tmp=f+'.'+nonce()+'.partial';fs.writeFileSync(tmp,JSON.stringify(x,null,2)+'\n',{flag:'wx'});fs.renameSync(tmp,f)}
function checkFile(f,h){ensure(sha(fs.readFileSync(f))===h,`Artifact hash mismatch: ${f}`)}
function exactReplace(s,a,b){ensure(s.split(a).length===2,`Unexpected template anchor: ${a.slice(0,100)}`);return s.replace(a,b)}
function manifestRow(x){const r={asset_id:x.asset_id,bucket:x.storage_bucket,storage_key:x.storage_key,bytes:bytes(x.byte_size),sha256:x.sha256,mime_type:x.mime_type};ensure(uuid(r.asset_id)&&digest(r.sha256)&&typeof r.mime_type==='string'&&r.mime_type.length>0&&uuid(x.storage_object_id)&&bytes(x.metadata?.size)===r.bytes,'Invalid source Storage record');objectURL(LOCAL,r);return r}
function objectURL(base,r,upload=false){ensure(/^[a-z0-9-]+$/.test(r.bucket),'Invalid bucket');ensure(typeof r.storage_key==='string','Invalid path');const parts=r.storage_key.split('/');ensure(parts.every(p=>p&&p!=='.'&&p!=='..'&&!p.includes('\\')&&!/[\x00-\x1f]/.test(p)),'Invalid Storage path');return `${base}/storage/v1/object/${upload?'':'authenticated/'}${r.bucket}/${parts.map(encodeURIComponent).join('/')}`}
function mergeFiles(candidates){const m=new Map();for(const c of candidates)for(const f of c.files){const k=key(f);if(m.has(k))ensure(same(m.get(k),f),'Conflicting shared file');else m.set(k,f)}return m}
function verifyCandidate(p,listing,branding){
 for(const [, ,k] of TABLES)array(p[k]);
 ensure(p.listings.length===1&&p.listings[0].id===listing.id&&p.listings[0].machine_id===listing.machine_id&&p.listings[0].kind==='sale'&&p.listings[0].publication_status==='draft'&&p.listings[0].deleted_at===null,'Sale scope mismatch');
 ensure(p.machines.length===1&&p.machines[0].id===listing.machine_id&&p.machines[0].publication_status==='draft'&&p.machines[0].deleted_at===null,'Machine scope mismatch');
 const review=p.additional_review;ensure(review&&typeof review==='object','Missing dependency review');
 const bad=Object.entries(review).filter(([k,v])=>k!=='branding_operations'&&Number(v)!==0);if(bad.length)return {defer:`Unsupported dependencies: ${bad.map(([k,v])=>`${k}=${v}`).join(', ')}`};
 const assets=new Map(p.media_assets.map(a=>[a.id,a]));ensure(assets.size===p.media_assets.length,'Duplicate asset identity');
 const files=array(p.storage_objects).map(manifestRow);ensure(files.length===assets.size&&new Set(files.map(key)).size===files.length&&new Set(files.map(f=>f.asset_id)).size===files.length,'Incomplete Storage closure');
 for(const f of files){const a=assets.get(f.asset_id);ensure(a&&a.storage_bucket===f.bucket&&a.storage_key===f.storage_key&&a.sha256===f.sha256&&bytes(a.byte_size)===f.bytes&&a.mime_type===f.mime_type,'Media metadata mismatch')}
 const ops=branding.filter(o=>o.machine_id===listing.machine_id||assets.has(o.asset_id));ensure(ops.length===Number(review.branding_operations),'Branding scope changed');
 for(const o of ops){const a=assets.get(o.asset_id),s=assets.get(o.source_id);if(!(o.operation_state==='completed'&&o.completed_at&&uuid(o.actor_id)&&a&&s&&o.machine_id===listing.machine_id&&a.original_asset_id===s.id&&a.sha256===o.output_sha256&&s.sha256===o.source_sha256&&a.storage_key===o.storage_key&&bytes(a.byte_size)===bytes(o.expected_byte_size)&&a.variant_name==='branded'&&a.storage_bucket==='machine-images'&&a.mime_type==='image/webp'&&['review','ready'].includes(a.processing_status)&&a.review_status!=='rejected'&&a.deleted_at===null&&a.is_public_approved===false&&s.variant_name==='original'&&s.deleted_at===null&&p.machine_media.some(m=>m.machine_id===listing.machine_id&&m.media_id===s.id&&m.deleted_at===null)))return {defer:'Branding lifecycle or media dependency not eligible for archive-only migration'};}
 return {id:listing.id,catalog:listing.catalog_number,priority:MERLO.has(listing.catalog_number)?1:2,branding:ops,files};
}
function classifyObjects(s,planned=new Map()){
 const known=new Map();for(const a of s.assets){const f={asset_id:a.id,bucket:a.bucket,storage_key:a.storage_key,bytes:bytes(a.bytes),sha256:a.sha256,mime_type:a.mime_type};ensure(uuid(f.asset_id)&&digest(f.sha256)&&!known.has(key(f)),'Cloud asset identity conflict');known.set(key(f),f)}
 const actual=new Map();let marker=0,total=0;const buckets=new Map(s.buckets.map(b=>[b.id,b.public]));
 for(const o of s.objects){if(o.id===MARKER){ensure(o.bucket==='media-originals'&&o.storage_key==='.emptyFolderPlaceholder'&&bytes(o.bytes)===0&&o.mime_type==='application/octet-stream'&&!known.has(key(o)),'Marker changed');marker++;continue}const f=known.get(key(o))||planned.get(key(o));ensure(f,`Unexpected unregistered Cloud object: ${key(o)}`);ensure(!actual.has(key(o))&&bytes(o.bytes)===f.bytes&&buckets.get(o.bucket)===false,'Cloud object metadata or bucket conflict');actual.set(key(o),f);total+=f.bytes}
 ensure(marker===1,'Storage marker missing or duplicated');for(const k of known.keys())ensure(actual.has(k),'Registered Cloud asset missing physical object');ensure(total<=CAP,'Storage operational cap exceeded');return {known,actual,total,buckets};
}
function selfTest(){const f={asset_id:'a',bucket:'x',storage_key:'a',bytes:10,sha256:'a'.repeat(64)};ensure(mergeFiles([{files:[f]},{files:[f]}]).size===1,'Dedup test');let failed=false;try{mergeFiles([{files:[f]},{files:[{...f,bytes:11}]}])}catch{failed=true}ensure(failed,'Conflict test');failed=false;try{objectURL(LOCAL,{bucket:'x',storage_key:'a/../b'})}catch{failed=true}ensure(failed,'Path test');ensure(hexJson('7b2278223a22d0b0227d').x==='а','UTF8 test');ensure(TABLES.length===21,'Table scope');const fixture={id:'00000000-0000-0000-0000-000000000001',catalog:'TEST',priority:2,payload64:Buffer.from('{"n":9007199254740993,"name":"тест"}','utf8').toString('base64'),branding:[],files:[]};const snap={fingerprint:'test',machines:0,listings:[],assets:[]};const ff={known:new Map()};const rehearsal=makeSQL([fixture],snap,ff,[],false),final=makeSQL([fixture],snap,ff,[],true);ensure(!/__[A-Z_]+__/.test(rehearsal)&&!/^\s*COMMIT;/m.test(rehearsal)&&/^ROLLBACK;/m.test(rehearsal)&&rehearsal.includes(fixture.payload64),'Rehearsal generation/byte preservation test');ensure((final.match(/^COMMIT;/gm)||[]).length===1&&!/^ROLLBACK;/m.test(final)&&final.includes('BULK_COMMITTED'),'Final SQL generation test');console.log('PASS: offline JS self-tests (dedup, conflict, path, UTF-8, exact payload bytes, generated transaction guards)')}
if(process.argv.includes('--self-test')){selfTest();process.exit(0)}

const password=process.env.STAIGER_DB_PASSWORD,secret=process.env.STAIGER_CLOUD_SECRET;
delete process.env.STAIGER_DB_PASSWORD;delete process.env.STAIGER_CLOUD_SECRET;
let remoteCert;
function docker(args,{cloud=false,quiet=false,allowFail=false}={}){const env={...process.env};delete env.PGPASSWORD;if(cloud)env.PGPASSWORD=password;const r=spawnSync('docker',args,{env,encoding:'utf8',maxBuffer:128*1024*1024,stdio:['ignore','pipe',quiet?'pipe':'inherit'],windowsHide:true});if(r.error)throw r.error;if(!allowFail)ensure(r.status===0,`Docker/psql failed (exit ${r.status})${quiet&&r.stderr?' — '+r.stderr.slice(-1000):''}`);return r}
const cloudEnv=()=>['-e','PGPASSWORD','-e','PGSSLMODE=verify-full','-e',`PGSSLROOTCERT=${remoteCert}`,'-e','PGCONNECT_TIMEOUT=15'];
function psqlFile(sql,{cloud=false,readOnly=false,allowFail=false,label='query'}={}){const id=nonce();const local=path.join(work,`${label}-${id}.sql`),remote=`/tmp/staiger_bulk_${id}.sql`;fs.writeFileSync(local,sql,{flag:'wx'});try{docker(['cp',local,`${CONTAINER}:${remote}`],{quiet:true});const env=cloud?cloudEnv():[];if(readOnly)env.push('-e','PGOPTIONS=-c default_transaction_read_only=on');const r=docker(['exec',...env,CONTAINER,'psql',...(cloud?CONNECTION:['-U','postgres','-d','postgres']),'-X','-qAt','-v','ON_ERROR_STOP=1','-P','pager=off','-f',remote],{cloud,allowFail});return {status:r.status,stdout:r.stdout||'',file:local}}finally{docker(['exec',CONTAINER,'rm','-f','--',remote],{quiet:true,allowFail:true})}}
function query(sql,cloud=false,label='query'){const r=psqlFile(`BEGIN READ ONLY;\nSET LOCAL TIME ZONE 'UTC';\nSELECT encode(convert_to((${sql})::text,'UTF8'),'hex');\nROLLBACK;\n`,{cloud,readOnly:true,label});return hexJson(r.stdout.trim())}
function snapshot(){return query(`SELECT jsonb_build_object('fingerprint',${fingerprintSQL()},'database_bytes',pg_database_size(current_database()),'ledger',(SELECT count(*) FROM supabase_migrations.schema_migrations),'super_admin',private.is_active_super_admin_identity('9ffa1149-4762-4316-ac1d-699ad03ef978'),'machines',(SELECT count(*) FROM public.machines),'listings',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'kind',kind,'status',publication_status,'deleted',deleted_at) ORDER BY id) FROM public.listings),'[]'::jsonb),'assets',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'bucket',storage_bucket,'storage_key',storage_key,'bytes',byte_size,'sha256',sha256,'mime_type',mime_type) ORDER BY id) FROM public.media_assets),'[]'::jsonb),'objects',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'bucket',bucket_id,'storage_key',name,'bytes',metadata->>'size','mime_type',metadata->>'mimetype') ORDER BY id) FROM storage.objects),'[]'::jsonb),'buckets',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'public',public) ORDER BY id) FROM storage.buckets),'[]'::jsonb))`,true,'cloud-snapshot')}
function ensureCloud(s){ensure(s.ledger===24&&s.super_admin===true,'Cloud ledger or SUPER ADMIN changed');ensure(bytes(s.database_bytes)<DB_CAP,'Database operational cap reached');ensure(s.listings.every(l=>l.status==='draft'&&l.deleted===null),'Existing publication scope changed')}
function createCandidates(s){
 const rentalRoot=path.join(base,'RENTAL_BATCH');const rentalPayload=path.join(rentalRoot,'rental-payload.json');checkFile(rentalPayload,'604DCF87243F61025AB9C126CBB8F3DE58DD00AE5901B21C3D89EAB3BFD7F488');
 const rental=json(rentalPayload);const template=fs.readFileSync(path.join(rentalRoot,'rental-export.sql'),'utf8');
 ensure(/^\s*BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;/im.test(template)&&!/^\s*COMMIT\s*;/im.test(template)&&[...template.matchAll(/^\s*ROLLBACK\s*;\s*$/gim)].length===1,'Export transaction guard changed');
 const matches=[...template.matchAll(/decode\('([A-Za-z0-9+/=]+)','base64'\)/g)];ensure(matches.length===1,'Export selection anchor changed');const oldIds=JSON.parse(Buffer.from(matches[0][1],'base64').toString('utf8'));ensure(oldIds.length===164&&new Set(oldIds).size===164&&rental.listings.every(l=>oldIds.includes(l.id)),'Rental export template identity mismatch');
 const saleTemplate=exactReplace(template,"WHERE l.kind='rental'","WHERE l.kind='sale'");
 const localBefore=query(`SELECT to_jsonb(${fingerprintSQL()})`,false,'local-fingerprint-before');
 const planFile=path.join(base,'migration-plan.json');checkFile(planFile,'BFA582B44409A4E7589D930C6BB5D8B92D37929AB6D9641C3C0F8120C6607FCE');const plan=array(json(planFile));const merloIds=new Set(plan.filter(x=>x.kind==='sale'&&MERLO.has(x.catalog_number)).map(x=>x.listing_id));ensure(merloIds.size===6,'MERLO priority identity mismatch');
 const inventory=query(`SELECT COALESCE(jsonb_agg(jsonb_build_object('id',l.id,'machine_id',l.machine_id,'catalog_number',m.catalog_number) ORDER BY l.id),'[]'::jsonb) FROM public.listings l JOIN public.machines m ON m.id=l.machine_id WHERE l.kind='sale' AND l.publication_status='draft' AND l.deleted_at IS NULL AND m.publication_status='draft' AND m.deleted_at IS NULL`,false,'local-inventory');
 const branding=query(`SELECT COALESCE(jsonb_agg(to_jsonb(o) ORDER BY o.id),'[]'::jsonb) FROM private.media_branding_operations o`,false,'local-branding');
 ensure([...merloIds].every(id=>inventory.some(l=>l.id===id)),'MERLO listing scope changed');
 const cloudIds=new Set(s.listings.map(l=>l.id));const pending=inventory.filter(l=>!cloudIds.has(l.id));const candidates=[],deferred=[];
 for(let i=0;i<pending.length;i+=20){const chunk=pending.slice(i,i+20);const sql=chunk.map(l=>{ensure(uuid(l.id)&&uuid(l.machine_id)&&typeof l.catalog_number==='string'&&l.catalog_number.length>0,'Invalid listing ID or catalog number');return exactReplace(saleTemplate,matches[0][0],`decode('${b64([l.id])}','base64')`)}).join('\n');
  const result=psqlFile(sql,{readOnly:true,label:'local-export'});const lines=result.stdout.trim().split(/\r?\n/);ensure(lines.length===chunk.length,'Unexpected export output count');
 for(let j=0;j<chunk.length;j++){const l=chunk[j];try{const c=verifyCandidate(hexJson(lines[j]),l,branding);if(c.defer)deferred.push({id:l.id,catalog:l.catalog_number,reason:c.defer});else {c.payload64=Buffer.from(lines[j],'hex').toString('base64');c.priority=merloIds.has(l.id)?1:2;candidates.push(c)}}catch(e){deferred.push({id:l.id,catalog:l.catalog_number,reason:e.message})}}
 console.log(`LOCAL INVENTORY: ${Math.min(i+20,pending.length)}/${pending.length}; eligible=${candidates.length}; deferred=${deferred.length}`)}
 const localAfter=query(`SELECT to_jsonb(${fingerprintSQL()})`,false,'local-fingerprint-after');ensure(localBefore===localAfter,'Local catalogue changed during export');return {candidates,deferred,rentalDocs:rental.technical_document_versions.map(d=>({id:d.id,created_at:d.created_at})),localSales:inventory.length};
}
function makeSQL(candidates,s,files,rentalDocs,final){const config={baseline_fingerprint:s.fingerprint,baseline_machines:s.machines,baseline_listings:s.listings.length,baseline_media:s.assets.length,baseline_rentals:s.listings.filter(l=>l.kind==='rental').length,baseline_sales:s.listings.filter(l=>l.kind==='sale').length,baseline_files:[...files.known.values()],rental_docs:rentalDocs,final,storage_cap:CAP,db_cap:DB_CAP};
 const inserts=candidates.map((c,i)=>`INSERT INTO bulk_candidates VALUES (${i+1},${esc(c.id)}::uuid,(${sqlJson(c.catalog)}#>>'{}'),${c.priority},convert_from(decode('${c.payload64}','base64'),'UTF8')::jsonb,${sqlJson(c.branding)});`).join('\n');
 return sqlTemplate.replaceAll('__CONFIG__',sqlJson(config)).replaceAll('__FINGERPRINT__',fingerprintSQL()).replaceAll('__CANDIDATES__',()=>inserts).replaceAll('__TABLES__',TABLES.map(([s,t,k],i)=>`(${i+1},'${s}','${t}','${k}')`).join(',\n')).replaceAll('__END__',final?'COMMIT;\n\\echo BULK_COMMITTED':'ROLLBACK;\n\\echo BULK_ROLLED_BACK');
}
function parseResult(out){const line=out.split(/\r?\n/).find(x=>x.startsWith('BULK_RESULT:'));ensure(line,'Missing SQL result');return hexJson(line.slice('BULK_RESULT:'.length))}
async function request(uri,headers,opts={}){return fetch(uri,{...opts,headers,redirect:'error',signal:AbortSignal.timeout(120000)})}
async function getBytes(base,f,headers){const r=await request(objectURL(base,f),headers);ensure(r.ok,`Storage GET failed (${r.status}): ${key(f)}`);const buf=Buffer.from(await r.arrayBuffer());ensure(buf.length===f.bytes&&sha(buf)===f.sha256.toUpperCase(),`SHA-256/size conflict: ${key(f)}`);return buf}
function getLocalHeaders(){for(const name of ['supabase_storage_staiger-bg-phase08-local','supabase_kong_staiger-bg-phase08-local']){const r=docker(['inspect','--format','{{json .Config.Env}}',name],{quiet:true,allowFail:true});if(r.status!==0)continue;const env=Object.fromEntries(JSON.parse(r.stdout).map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)]));for(const n of ['SERVICE_KEY','SUPABASE_SERVICE_KEY','SUPABASE_SERVICE_ROLE_KEY','SERVICE_ROLE_KEY']){const k=env[n];if(k&&/^eyJ[^.]+\.[^.]+\.[^.]+$/.test(k))return {apikey:k,Authorization:`Bearer ${k}`};if(k&&/^sb_secret_[A-Za-z0-9_-]+$/.test(k))return {apikey:k}}}throw new Error('Local Storage service credential unavailable')}
function appendJournal(event,f){fs.appendFileSync(path.join(work,'storage-journal.jsonl'),JSON.stringify({time:new Date().toISOString(),event,...f})+'\n')}
async function transfer(selected,s,planned){const {known,actual,buckets}=classifyObjects(s,planned);const targets=[...planned.values()];const cloudHeaders={apikey:secret};for(const b of new Set(targets.map(f=>f.bucket))){ensure(buckets.get(b)===false,`Bucket not private: ${b}`);const r=await request(`${CLOUD_URL}/storage/v1/bucket/${encodeURIComponent(b)}`,cloudHeaders);ensure(r.ok,'Cloud bucket API failed');const body=await r.json();ensure(body.id===b&&body.public===false,'Cloud bucket API identity mismatch')}
 const localHeaders=getLocalHeaders();const dir=path.join(work,'files');fs.mkdirSync(dir,{recursive:true});let verified=0,uploaded=0,reused=0;for(const f of targets){const k=key(f);if(known.has(k)){ensure(same(known.get(k),f),'Shared asset identity conflict');reused++;continue}if(!actual.has(k)){const dest=path.join(dir,`${f.asset_id}.bin`);let buf;if(fs.existsSync(dest)){buf=fs.readFileSync(dest);ensure(buf.length===f.bytes&&sha(buf)===f.sha256.toUpperCase(),'Cached local file mismatch')}else{const merlo=path.join(base,'MERLO_BATCH','files',`${f.asset_id}.bin`);if(fs.existsSync(merlo)){buf=fs.readFileSync(merlo);ensure(buf.length===f.bytes&&sha(buf)===f.sha256.toUpperCase(),'MERLO cached file mismatch')}else buf=await getBytes(LOCAL,f,localHeaders);fs.writeFileSync(dest,buf,{flag:'wx'})}appendJournal('UPLOAD_STARTED',f);const response=await request(objectURL(CLOUD_URL,f,true),{...cloudHeaders,'x-upsert':'false','Content-Type':f.mime_type},{method:'POST',body:buf});ensure([200,201].includes(response.status),`Upload not confirmed (${response.status}): ${k}; restart only after reconciliation`);uploaded++}else ensure(same(actual.get(k),f),'Pending object conflict');await getBytes(CLOUD_URL,f,cloudHeaders);appendJournal('CLOUD_VERIFIED',f);verified++;if(verified%50===0||verified===targets.length-reused)console.log(`CLOUD VERIFIED NEW/PENDING: ${verified}; new uploads=${uploaded}; shared=${reused}`)}return {verified,uploaded,reused};}
function backup(state){const file=path.join(work,'cloud-pre-bulk.dump'),list=path.join(work,'cloud-pre-bulk.list');if(state.backup){checkFile(file,state.backup);ensure(fs.existsSync(list),'Backup archive inventory missing');return}ensure(!fs.existsSync(file),'Existing unrecorded backup; inspect before retry');const id=nonce(),remote=`/tmp/staiger_bulk_${id}.dump`,remoteList=`/tmp/staiger_bulk_${id}.list`;try{docker(['exec',...cloudEnv(),CONTAINER,'pg_dump',...CONNECTION,'--format=custom','--lock-wait-timeout=10s',...['public','private','auth','storage','supabase_migrations'].map(s=>`--schema=${s}`),`--file=${remote}`],{cloud:true});docker(['exec',CONTAINER,'pg_restore','--list',`--file=${remoteList}`,remote]);docker(['cp',`${CONTAINER}:${remote}`,file],{quiet:true});docker(['cp',`${CONTAINER}:${remoteList}`,list],{quiet:true});ensure(fs.statSync(file).size>0&&fs.statSync(list).size>0,'Backup archive empty');state.backup=sha(fs.readFileSync(file));writeJSON(statePath,state);console.log('PASS: Backup archive inventory readable, SHA256 recorded')}finally{docker(['exec',CONTAINER,'rm','-f','--',remote,remoteList],{quiet:true,allowFail:true})}}
async function main(){selfTest();ensure(password&&secret&&/^sb_secret_[A-Za-z0-9_-]+$/.test(secret),'Cloud password or secret key missing');fs.mkdirSync(work,{recursive:true});const cert=path.join(os.homedir(),'Downloads','prod-ca-2021.crt');remoteCert=`/tmp/staiger_bulk_${nonce()}.crt`;docker(['cp',cert,`${CONTAINER}:${remoteCert}`],{quiet:true});let state=fs.existsSync(statePath)?json(statePath):null;ensure(!state||['PREPARED','COMMIT_UNKNOWN','COMPLETE'].includes(state.phase),'Unexpected journal state');let s=snapshot();ensureCloud(s);
 if(state?.phase==='COMPLETE'){console.log('Already completed. Report:',path.join(work,'report.json'));return}
 if(state?.phase==='COMMIT_UNKNOWN'){checkFile(path.join(work,'accepted.json'),state.acceptedHash);checkFile(path.join(work,'rental-documents.json'),state.rentalDocsHash);if(state.finalFingerprint&&s.fingerprint===state.finalFingerprint){const files=mergeFiles(json(path.join(work,'accepted.json')));const c=classifyObjects(s,files);ensure([...files.keys()].every(k=>c.known.has(k)),'Committed media reconciliation failed');state.phase='COMPLETE';writeJSON(statePath,state);writeJSON(path.join(work,'report.json'),{status:'COMMITTED_RECONCILED',machines:s.machines,listings:s.listings.length,storageBytes:c.total,brandingHistory:'ARCHIVED_NOT_INSERTED',accepted:state.rehearsal.accepted,deferred:[...state.rehearsal.deferred,...(state.unsupported||[])],databaseBytes:s.database_bytes,adjustments:state.finalAdjustments||[],applicationAcceptance:'PENDING'});console.log('PASS: Prior COMMIT reconciled without retry');return}ensure(s.fingerprint===state.baselineFingerprint,'Uncertain COMMIT: business fingerprint changed; do not retry');state.phase='PREPARED';writeJSON(statePath,state)}
 let selected,rentalDocs;
 if(!state){const f=classifyObjects(s);const rentalDir=path.join(base,'RENTAL_BATCH');const rm=path.join(rentalDir,'storage-manifest.json');checkFile(rm,'DC63252235980A6FAE8701E282020F8C25532EE72BDFE8F96DFBF64ECDD146C6');checkFile(path.join(rentalDir,'cloud-storage-transfer.jsonl'),'FCAD9582F09F124FBB2B621FC73377A5D8C83FC5D7296F368BA05E4C876FB726');ensure(s.machines===164&&s.listings.length===164&&s.listings.every(l=>l.kind==='rental')&&f.known.size===599&&f.total===52634034&&json(rm).every(x=>f.known.has(key(x))&&same(f.known.get(key(x)),x)),'Current baseline differs from accepted rental catalogue');console.log(`CLOUD BASELINE: ${s.machines} machines, ${s.listings.length} listings, ${f.total} bytes`);const inv=createCandidates(s);writeJSON(path.join(work,'inventory.json'),{localSales:inv.localSales,eligible:inv.candidates.map(c=>({id:c.id,catalog:c.catalog,files:c.files.length,branding:c.branding.length})),deferred:inv.deferred});ensure(inv.candidates.length>0,'No eligible remaining sale candidates');const rawSize=inv.candidates.reduce((n,c)=>n+Math.ceil(c.payload64.length*3/4),0);ensure(rawSize*2+bytes(s.database_bytes)<DB_CAP,'Conservative temporary SQL payload budget exceeded');
 console.log('=== AUTOMATED SQL REHEARSAL (ROLLBACK ONLY) ===');const rr=psqlFile(makeSQL(inv.candidates,s,f,inv.rentalDocs,false),{cloud:true,label:'bulk-rehearsal'});ensure(rr.stdout.includes('BULK_ROLLED_BACK'),'Rollback marker missing');const result=parseResult(rr.stdout);ensure(result.accepted.length>0,'No candidate passed rehearsal');const ids=new Set(result.accepted.map(x=>x.id));selected=inv.candidates.filter(c=>ids.has(c.id));const order=new Map(result.accepted.map((x,i)=>[x.id,i]));selected.sort((a,b)=>order.get(a.id)-order.get(b.id));ensure(selected.length===ids.size,'Rehearsal selection mismatch');rentalDocs=inv.rentalDocs;const after=snapshot();ensure(after.fingerprint===s.fingerprint,'Rehearsal rollback changed business fingerprint');const af=classifyObjects(after);ensure(af.total===f.total&&af.actual.size===f.actual.size&&JSON.stringify(after.objects)===JSON.stringify(s.objects)&&JSON.stringify(after.buckets)===JSON.stringify(s.buckets),'Rehearsal changed Storage baseline');ensureCloud(after);s=after;
 writeJSON(path.join(work,'accepted.json'),selected);writeJSON(path.join(work,'rental-documents.json'),rentalDocs);writeJSON(path.join(work,'rehearsal-report.json'),{...result,unsupported:inv.deferred});state={phase:'PREPARED',baselineFingerprint:s.fingerprint,acceptedHash:sha(fs.readFileSync(path.join(work,'accepted.json'))),rentalDocsHash:sha(fs.readFileSync(path.join(work,'rental-documents.json'))),rehearsal:result,unsupported:inv.deferred};writeJSON(statePath,state);
 }else{checkFile(path.join(work,'accepted.json'),state.acceptedHash);checkFile(path.join(work,'rental-documents.json'),state.rentalDocsHash);ensure(s.fingerprint===state.baselineFingerprint,'Cloud business baseline changed since preparation');selected=json(path.join(work,'accepted.json'));rentalDocs=json(path.join(work,'rental-documents.json'))}
 const planned=mergeFiles(selected);const pre=classifyObjects(s,planned);let expectedBytes=pre.total;for(const [k,f] of planned)if(!pre.actual.has(k))expectedBytes+=f.bytes;ensure(expectedBytes<=CAP,'Projected Storage cap exceeded');ensure(expectedBytes===state.rehearsal.storage_bytes,'Storage plan changed');console.log(`APPROVAL: ${selected.length} sale listings; MERLO=${selected.filter(x=>x.priority===1).length}; projected Storage=${expectedBytes} bytes; rehearsal database=${state.rehearsal.database_bytes} bytes; deferred=${state.rehearsal.deferred.length+(state.unsupported||[]).length}; archived Branding=${new Set(selected.flatMap(c=>c.branding.map(o=>o.id))).size}`);console.log('No publication. No overwrites. Existing Cloud data protected. Historical completed Branding operations remain archive-only.');
 const rl=readline.createInterface({input:stdin,output:stdout});let approval;try{approval=await rl.question('Type MIGRATE BULK to upload and commit, or anything else to stop: ')}finally{rl.close()}if(approval!=='MIGRATE BULK'){console.log('Prepared only; Cloud business and Storage unchanged by this approval step.');return}
 s=snapshot();ensureCloud(s);ensure(s.fingerprint===state.baselineFingerprint,'Cloud changed while waiting for approval');const approvedStorage=classifyObjects(s,planned);ensure(approvedStorage.total+[...planned.values()].filter(f=>!approvedStorage.actual.has(key(f))).reduce((n,f)=>n+f.bytes,0)===expectedBytes,'Cloud Storage changed while waiting for approval');backup(state);console.log('=== CLOUD STORAGE TRANSFER ===');const transferResult=await transfer(selected,s,planned);s=snapshot();ensureCloud(s);ensure(s.fingerprint===state.baselineFingerprint,'Cloud business drift during transfer');const uploaded=classifyObjects(s,planned);ensure(uploaded.total===expectedBytes&&[...planned.keys()].every(k=>uploaded.actual.has(k)),'Storage final inventory incomplete');
 console.log('=== FINAL DATABASE IMPORT ===');state.phase='COMMIT_UNKNOWN';delete state.finalFingerprint;delete state.finalAdjustments;writeJSON(statePath,state);const r=psqlFile(makeSQL(selected,s,uploaded,rentalDocs,true),{cloud:true,allowFail:true,label:'bulk-final'});fs.writeFileSync(path.join(work,'final-sql-output.txt'),r.stdout);let result;try{result=parseResult(r.stdout);state.finalFingerprint=result.fingerprint;state.finalAdjustments=result.adjustments;writeJSON(statePath,state)}catch{}ensure(r.status===0&&r.stdout.includes('BULK_COMMITTED')&&result,'Final outcome uncertain; re-run reconciles or stops without blind retry');const post=snapshot();ensure(post.fingerprint===result.fingerprint,'Post-COMMIT fingerprint mismatch');const end=classifyObjects(post);ensure(end.total===expectedBytes&&[...planned.keys()].every(k=>end.known.has(k)),'Post-COMMIT Storage reconciliation failed');ensure(post.listings.length===s.listings.length+selected.length,'Post-COMMIT listing count mismatch');
 writeJSON(path.join(work,'report.json'),{status:'COMMITTED',machines:post.machines,listings:post.listings.length,rental:post.listings.filter(x=>x.kind==='rental').length,sale:post.listings.filter(x=>x.kind==='sale').length,storageBytes:end.total,databaseBytes:post.database_bytes,transfer:transferResult,accepted:result.accepted,deferred:[...state.rehearsal.deferred,...(state.unsupported||[])],brandingHistory:'ARCHIVED_NOT_INSERTED',brandingOperationIds:[...new Set(selected.flatMap(c=>c.branding.map(o=>o.id)))],adjustments:result.adjustments,backupSHA256:state.backup,applicationAcceptance:'PENDING'});state.phase='COMPLETE';writeJSON(statePath,state);console.log('PASS: BULK MIGRATION COMMITTED');console.log(`Machines: ${post.machines}; listings: ${post.listings.length}; Storage: ${end.total} bytes; database: ${post.database_bytes} bytes`);console.log('Report:',path.join(work,'report.json'));
}
try{await main()}catch(e){console.error('STOP:',e.message);console.error('No automatic overwrite or blind COMMIT retry. Evidence:',work);process.exitCode=1}finally{if(remoteCert)docker(['exec',CONTAINER,'rm','-f','--',remoteCert],{quiet:true,allowFail:true})}
'@
    $importSql = @'
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='900s';
SET LOCAL TIME ZONE 'UTC';
LOCK TABLE public.categories,public.manufacturers,public.category_translations,
 public.specification_definitions,public.specification_definition_translations,
 public.machines,public.listings,public.machine_translations,public.listing_translations,
 public.machine_specifications,public.media_assets,public.category_media,public.machine_media,
 public.technical_document_families,public.technical_document_versions,public.machine_documents,
 public.listing_documents,public.technical_document_categories,private.machine_confidential_details,
 private.phase10_legacy_import_records,private.phase10_legacy_unresolved_specifications,
 private.media_branding_operations IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE storage.buckets,storage.objects IN SHARE MODE;
SET CONSTRAINTS ALL IMMEDIATE;
CREATE TEMP TABLE bulk_config ON COMMIT DROP AS SELECT __CONFIG__ AS data;
CREATE TEMP TABLE bulk_candidates(seq integer PRIMARY KEY,id uuid UNIQUE,catalog text,priority integer,payload jsonb,branding jsonb) ON COMMIT DROP;
__CANDIDATES__
CREATE TEMP TABLE bulk_tables(ord integer PRIMARY KEY,sch text,tbl text,payload_key text) ON COMMIT DROP;
INSERT INTO bulk_tables VALUES __TABLES__;
CREATE TEMP TABLE bulk_files(asset_id uuid UNIQUE NOT NULL,bucket text,storage_key text,bytes bigint NOT NULL,sha256 text NOT NULL,PRIMARY KEY(bucket,storage_key)) ON COMMIT DROP;
CREATE TEMP TABLE bulk_expected(target text,pk jsonb,source_content jsonb,expected jsonb,last_seen integer NOT NULL,PRIMARY KEY(target,pk)) ON COMMIT DROP;
CREATE TEMP TABLE bulk_protected(target text,content jsonb) ON COMMIT DROP;
CREATE TEMP TABLE bulk_adjustments(target text,pk jsonb,field text,source_value jsonb,cloud_value jsonb,PRIMARY KEY(target,pk,field)) ON COMMIT DROP;
CREATE TEMP TABLE bulk_results(ord integer PRIMARY KEY,id uuid UNIQUE,catalog text,status text,reason text,additional_bytes bigint) ON COMMIT DROP;

DO $bulk$
DECLARE
 cfg jsonb; final_mode boolean; db_cap bigint; storage_cap bigint;
 candidate record; table_spec record; actor record; previous record;
 payload jsonb; item jsonb; rows_json jsonb; row_key jsonb;
 actual jsonb; normalized jsonb; source_normalized jsonb;
 relation regclass; target_name text; predicate_sql text; columns_sql text;
 inserted integer; reused integer; processed integer; source_count integer;
 ordinal integer:=0; additional bigint; planned_bytes bigint; baseline_bytes bigint;
 began timestamptz; ended timestamptz; err text; err_state text;
 matched bigint; missing bigint; expected_count bigint; baseline_count bigint;
BEGIN
 SELECT data INTO STRICT cfg FROM bulk_config;
 final_mode := (cfg->>'final')::boolean;
 db_cap := (cfg->>'db_cap')::bigint;
 storage_cap := (cfg->>'storage_cap')::bigint;
 IF current_user <> 'postgres' OR (SELECT count(*) FROM supabase_migrations.schema_migrations)<>24
    OR NOT private.is_active_super_admin_identity('9ffa1149-4762-4316-ac1d-699ad03ef978') THEN
   RAISE EXCEPTION 'STOP: Cloud runtime identity or migration ledger changed';
 END IF;
 IF __FINGERPRINT__ IS DISTINCT FROM cfg->>'baseline_fingerprint' THEN
   RAISE EXCEPTION 'STOP: Cloud business fingerprint changed before transaction';
 END IF;
 IF pg_database_size(current_database())>=db_cap THEN RAISE EXCEPTION 'STOP: Database operating quota'; END IF;
 IF (SELECT count(*) FROM public.machines)<>(cfg->>'baseline_machines')::bigint
    OR (SELECT count(*) FROM public.listings)<>(cfg->>'baseline_listings')::bigint
    OR (SELECT count(*) FROM public.media_assets)<>(cfg->>'baseline_media')::bigint THEN
   RAISE EXCEPTION 'STOP: Baseline counts changed';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.id='d87e2c16-afcb-4fdb-bbcb-9a285feeac7b'
   AND o.bucket_id='media-originals' AND o.name='.emptyFolderPlaceholder'
   AND o.metadata->>'size'='0' AND o.metadata->>'mimetype'='application/octet-stream') THEN
   RAISE EXCEPTION 'STOP: Storage marker changed';
 END IF;
 INSERT INTO bulk_files SELECT (f.value->>'asset_id')::uuid,f.value->>'bucket',f.value->>'storage_key',
   (f.value->>'bytes')::bigint,f.value->>'sha256'
 FROM jsonb_array_elements(cfg->'baseline_files') f;
 IF (SELECT count(*) FROM bulk_files)<>(cfg->>'baseline_media')::bigint OR EXISTS (
    SELECT 1 FROM bulk_files f WHERE NOT EXISTS (
      SELECT 1 FROM public.media_assets a JOIN storage.objects o ON o.bucket_id=a.storage_bucket AND o.name=a.storage_key
      JOIN storage.buckets b ON b.id=o.bucket_id
      WHERE a.id=f.asset_id AND a.storage_bucket=f.bucket AND a.storage_key=f.storage_key
       AND a.byte_size=f.bytes AND lower(a.sha256::text)=lower(f.sha256)
       AND o.metadata->>'size'=f.bytes::text AND b.public IS FALSE)) THEN
   RAISE EXCEPTION 'STOP: Existing registered Storage identity mismatch';
 END IF;
 SELECT COALESCE(sum(bytes),0) INTO baseline_bytes FROM bulk_files;
 IF NOT final_mode AND ((SELECT count(*) FROM storage.objects)<>(SELECT count(*)+1 FROM bulk_files)
    OR (SELECT sum((metadata->>'size')::bigint) FROM storage.objects) IS DISTINCT FROM baseline_bytes::numeric) THEN
   RAISE EXCEPTION 'STOP: Unexpected physical Storage objects before rehearsal';
 END IF;
 FOR table_spec IN SELECT * FROM bulk_tables ORDER BY ord LOOP
    relation := format('%I.%I',table_spec.sch,table_spec.tbl)::regclass;
    EXECUTE format('INSERT INTO bulk_protected SELECT $1,to_jsonb(t)-ARRAY[''row_version'',''updated_at''] FROM %s t',relation)
      USING format('%I.%I',table_spec.sch,table_spec.tbl);
 END LOOP;
 INSERT INTO bulk_protected SELECT 'branding_live',to_jsonb(o) FROM private.media_branding_operations o;
 LOOP
   -- Recalculate marginal cost after each accepted closure; priorities are strict.
   SELECT c.* INTO candidate FROM bulk_candidates c
   WHERE NOT EXISTS (SELECT 1 FROM bulk_results r WHERE r.id=c.id)
   ORDER BY CASE WHEN final_mode THEN c.seq ELSE c.priority END,
    CASE WHEN final_mode THEN 0::numeric ELSE COALESCE((SELECT sum((f.value->>'byte_size')::bigint)
       FROM jsonb_array_elements(c.payload->'storage_objects') f
       WHERE NOT EXISTS (SELECT 1 FROM bulk_files bf WHERE bf.bucket=f.value->>'storage_bucket' AND bf.storage_key=f.value->>'storage_key')),0) END,
    c.seq LIMIT 1;
   EXIT WHEN NOT FOUND;
   ordinal := ordinal+1;
   payload := candidate.payload;
   additional := 0;
   BEGIN
     IF jsonb_array_length(payload->'listings')<>1 OR jsonb_array_length(payload->'machines')<>1
       OR payload->'listings'->0->>'id'<>candidate.id::text
       OR payload->'listings'->0->>'kind'<>'sale'
       OR payload->'listings'->0->>'publication_status'<>'draft'
       OR payload->'machines'->0->>'publication_status'<>'draft' THEN
       RAISE EXCEPTION 'Candidate identity or publication scope mismatch';
     END IF;
     IF EXISTS (SELECT 1 FROM public.listings WHERE id=candidate.id) THEN RAISE EXCEPTION 'Listing already exists'; END IF;
     IF EXISTS (SELECT 1 FROM jsonb_each_text(payload->'additional_review') d WHERE d.key<>'branding_operations' AND d.value::bigint<>0)
        OR jsonb_array_length(candidate.branding) IS DISTINCT FROM (payload->'additional_review'->>'branding_operations')::int THEN
       RAISE EXCEPTION 'Unsupported additional dependencies';
     END IF;
     IF EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'storage_objects') f JOIN bulk_files bf
          ON (bf.bucket=f.value->>'storage_bucket' AND bf.storage_key=f.value->>'storage_key') OR bf.asset_id=(f.value->>'asset_id')::uuid
          WHERE bf.asset_id IS DISTINCT FROM (f.value->>'asset_id')::uuid
             OR bf.bucket IS DISTINCT FROM f.value->>'storage_bucket' OR bf.storage_key IS DISTINCT FROM f.value->>'storage_key'
             OR bf.bytes IS DISTINCT FROM (f.value->>'byte_size')::bigint OR lower(bf.sha256) IS DISTINCT FROM lower(f.value->>'sha256')) THEN
       RAISE EXCEPTION 'Shared Storage identity conflict';
     END IF;
     IF EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'storage_objects') f
       WHERE NOT EXISTS (SELECT 1 FROM storage.buckets b WHERE b.id=f.value->>'storage_bucket' AND b.public IS FALSE)) THEN
       RAISE EXCEPTION 'Missing or public Storage bucket';
     END IF;
     SELECT COALESCE(sum((f.value->>'byte_size')::bigint),0) INTO additional
       FROM jsonb_array_elements(payload->'storage_objects') f
       WHERE NOT EXISTS (SELECT 1 FROM bulk_files bf WHERE bf.bucket=f.value->>'storage_bucket' AND bf.storage_key=f.value->>'storage_key');
     SELECT COALESCE(sum(bytes),0) INTO planned_bytes FROM bulk_files;
     IF planned_bytes+additional>storage_cap THEN RAISE EXCEPTION 'Storage operational cap'; END IF;
     IF pg_database_size(current_database())>=db_cap THEN RAISE EXCEPTION 'Database operating quota'; END IF;
     FOR table_spec IN SELECT * FROM bulk_tables ORDER BY ord LOOP
       target_name := format('%I.%I',table_spec.sch,table_spec.tbl);
       relation := target_name::regclass;
       rows_json := payload->table_spec.payload_key;
       IF jsonb_typeof(rows_json) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Missing payload: %',target_name; END IF;
       source_count := jsonb_array_length(rows_json);
       SELECT string_agg(format('t.%I = k.%I',a.attname,a.attname),' AND ' ORDER BY key_col.ord)
        INTO predicate_sql FROM pg_constraint c CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY key_col(attnum,ord)
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=key_col.attnum
        WHERE c.conrelid=relation AND c.contype='p';
       IF predicate_sql IS NULL THEN RAISE EXCEPTION 'Missing primary key: %',target_name; END IF;
       processed:=0;
       FOR item IN
         WITH RECURSIVE entries AS (
           SELECT e.value AS row_data,e.value->>'id' AS id,
             CASE table_spec.tbl WHEN 'categories' THEN e.value->>'parent_id'
               WHEN 'media_assets' THEN e.value->>'original_asset_id'
               WHEN 'technical_document_versions' THEN e.value->>'supersedes_version_id' ELSE NULL END AS parent
           FROM jsonb_array_elements(rows_json) e
         ), ordered AS (
           SELECT row_data,id,0 AS depth FROM entries WHERE parent IS NULL
           UNION ALL SELECT e.row_data,e.id,o.depth+1 FROM entries e JOIN ordered o ON o.id=e.parent WHERE o.depth<100
         ) SELECT row_data FROM ordered ORDER BY depth,row_data->>'created_at',id
       LOOP
         processed:=processed+1;
         IF EXISTS (SELECT 1 FROM jsonb_object_keys(item) f(name) WHERE NOT EXISTS (
           SELECT 1 FROM pg_attribute a WHERE a.attrelid=relation AND a.attname=f.name AND a.attnum>0
            AND NOT a.attisdropped AND a.attgenerated='' AND a.attidentity='')) THEN
           RAISE EXCEPTION 'Schema mismatch %',target_name;
         END IF;
         SELECT jsonb_object_agg(a.attname,item->a.attname) INTO row_key
          FROM pg_constraint c CROSS JOIN LATERAL unnest(c.conkey) key_col(attnum)
          JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=key_col.attnum
          WHERE c.conrelid=relation AND c.contype='p';
         IF row_key IS NULL OR EXISTS (SELECT 1 FROM jsonb_each(row_key) f WHERE f.value='null'::jsonb) THEN
           RAISE EXCEPTION 'Invalid primary key %',target_name;
         END IF;
         FOR actor IN SELECT a.attname,a.attnotnull FROM pg_constraint c
           JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
           WHERE c.conrelid=relation AND c.contype='f' AND c.confrelid='auth.users'::regclass AND cardinality(c.conkey)=1
         LOOP
           IF item->>actor.attname IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id=(item->>actor.attname)::uuid) THEN
             IF actor.attnotnull THEN RAISE EXCEPTION 'Required historical actor %.%',target_name,actor.attname; END IF;
             INSERT INTO bulk_adjustments VALUES(target_name,row_key,actor.attname,item->actor.attname,'null'::jsonb) ON CONFLICT DO NOTHING;
             item:=jsonb_set(item,ARRAY[actor.attname::text],'null'::jsonb);
           END IF;
         END LOOP;
         EXECUTE format('SELECT to_jsonb(r) FROM jsonb_populate_record(NULL::%s,$1) r',relation) INTO normalized USING item;
         normalized:=normalized-ARRAY['row_version','updated_at'];
         source_normalized:=normalized;
         EXECUTE format('SELECT to_jsonb(t) FROM %s t CROSS JOIN jsonb_populate_record(NULL::%s,$1) k WHERE %s',relation,relation,predicate_sql)
          INTO actual USING row_key;
         SELECT b.source_content,b.expected INTO previous FROM bulk_expected b WHERE b.target=target_name AND b.pk=row_key;
         IF FOUND THEN
           IF previous.source_content IS DISTINCT FROM source_normalized OR actual IS NULL
              OR (actual-ARRAY['row_version','updated_at']) IS DISTINCT FROM previous.expected THEN
             RAISE EXCEPTION 'Shared expected row conflict: % | %',target_name,row_key;
           END IF;
           UPDATE bulk_expected b SET last_seen=ordinal WHERE b.target=target_name AND b.pk=row_key;
         ELSE
           IF actual IS NOT NULL THEN
             -- Only previously accepted rental document timestamps may differ from their local source.
             IF target_name='public.technical_document_versions' AND (actual-ARRAY['row_version','updated_at']) IS DISTINCT FROM normalized
               AND (actual-ARRAY['row_version','updated_at','created_at']) IS NOT DISTINCT FROM (normalized-'created_at')
               AND actual->>'created_at' IS NOT NULL AND normalized->>'created_at' IS NOT NULL
               AND EXISTS (SELECT 1 FROM jsonb_array_elements(cfg->'rental_docs') d WHERE d.value->>'id'=row_key->>'id'
                  AND (d.value->>'created_at')::timestamptz=(normalized->>'created_at')::timestamptz) THEN
               INSERT INTO bulk_adjustments VALUES(target_name,row_key,'created_at',normalized->'created_at',actual->'created_at') ON CONFLICT DO NOTHING;
               normalized:=jsonb_set(normalized,'{created_at}',actual->'created_at');
             END IF;
             IF (actual-ARRAY['row_version','updated_at']) IS DISTINCT FROM normalized THEN
               RAISE EXCEPTION 'Existing row conflict: % | %',target_name,row_key;
             END IF;
           ELSE
             SELECT string_agg(format('%I',a.attname),',' ORDER BY a.attnum) INTO columns_sql FROM pg_attribute a
              WHERE a.attrelid=relation AND a.attnum>0 AND NOT a.attisdropped AND item ? a.attname::text;
             began:=clock_timestamp();
             EXECUTE format('INSERT INTO %s (%s) SELECT %s FROM jsonb_populate_record(NULL::%s,$1)',relation,columns_sql,columns_sql,relation) USING item;
             ended:=clock_timestamp();
             IF target_name='public.technical_document_versions' THEN
               EXECUTE format('SELECT to_jsonb(t) FROM %s t CROSS JOIN jsonb_populate_record(NULL::%s,$1) k WHERE %s',relation,relation,predicate_sql)
                INTO actual USING row_key;
               IF actual IS NULL OR (actual-ARRAY['row_version','updated_at','created_at']) IS DISTINCT FROM (normalized-'created_at') THEN
                 RAISE EXCEPTION 'New document content mismatch %',row_key;
               END IF;
               IF actual->'created_at' IS DISTINCT FROM normalized->'created_at' THEN
                 IF actual->>'created_at' IS NULL OR normalized->>'created_at' IS NULL OR ended<began
                   OR (actual->>'created_at')::timestamptz NOT BETWEEN began AND ended THEN
                   RAISE EXCEPTION 'Unexpected new document timestamp %',row_key;
                 END IF;
                 INSERT INTO bulk_adjustments VALUES(target_name,row_key,'created_at',normalized->'created_at',actual->'created_at') ON CONFLICT DO NOTHING;
               normalized:=jsonb_set(normalized,'{created_at}',actual->'created_at');
               END IF;
             END IF;
           END IF;
           INSERT INTO bulk_expected VALUES(target_name,row_key,source_normalized,normalized,ordinal);
         END IF;
       END LOOP;
       IF processed<>source_count THEN RAISE EXCEPTION 'Dependency ordering incomplete: %',target_name; END IF;
     END LOOP;
     -- Completed historical branding is archived; the live lifecycle remains untouched.
     IF (SELECT count(*) FROM jsonb_array_elements(candidate.branding) archived
         JOIN public.media_assets d ON d.id=(archived.value->>'asset_id')::uuid
          AND d.original_asset_id=(archived.value->>'source_id')::uuid AND d.sha256::text=archived.value->>'output_sha256'
          AND d.byte_size=(archived.value->>'expected_byte_size')::bigint AND d.storage_key=archived.value->>'storage_key'
         JOIN public.media_assets o ON o.id=(archived.value->>'source_id')::uuid AND o.sha256::text=archived.value->>'source_sha256'
         JOIN public.machines m ON m.id=(archived.value->>'machine_id')::uuid AND m.deleted_at IS NULL
         WHERE archived.value->>'operation_state'='completed' AND d.variant_name='branded' AND d.storage_bucket='machine-images'
          AND d.mime_type='image/webp' AND d.processing_status IN ('review','ready') AND d.deleted_at IS NULL
          AND d.review_status<>'rejected' AND d.is_public_approved IS FALSE AND o.variant_name='original' AND o.deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM public.machine_media mm WHERE mm.machine_id=m.id AND mm.media_id=o.id AND mm.deleted_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM private.media_branding_operations op WHERE op.id=(archived.value->>'id')::uuid OR op.asset_id=d.id)
        )<>jsonb_array_length(candidate.branding) THEN RAISE EXCEPTION 'Archived Branding reconciliation failed'; END IF;
     -- Check every row in the candidate immediately, including effects of triggers.
     FOR table_spec IN SELECT * FROM bulk_tables ORDER BY ord LOOP
       target_name:=format('%I.%I',table_spec.sch,table_spec.tbl); relation:=target_name::regclass;
       SELECT string_agg(format('t.%I = k.%I',a.attname,a.attname),' AND ' ORDER BY key_col.ord) INTO predicate_sql
        FROM pg_constraint c CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY key_col(attnum,ord)
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=key_col.attnum WHERE c.conrelid=relation AND c.contype='p';
       SELECT count(*) INTO expected_count FROM bulk_expected b WHERE b.target=target_name AND b.last_seen=ordinal;
       IF expected_count>0 THEN
         EXECUTE format('SELECT count(*) FROM bulk_expected b CROSS JOIN LATERAL jsonb_populate_record(NULL::%s,b.pk) k JOIN %s t ON %s WHERE b.target=$1 AND b.last_seen=$2 AND (to_jsonb(t)-ARRAY[''row_version'',''updated_at'']) IS NOT DISTINCT FROM b.expected',relation,relation,predicate_sql) INTO matched USING target_name,ordinal;
         IF matched<>expected_count THEN RAISE EXCEPTION 'Trigger content mismatch: %',target_name; END IF;
       END IF;
     END LOOP;
     INSERT INTO bulk_files SELECT (f.value->>'asset_id')::uuid,f.value->>'storage_bucket',f.value->>'storage_key',(f.value->>'byte_size')::bigint,f.value->>'sha256'
      FROM jsonb_array_elements(payload->'storage_objects') f WHERE true ON CONFLICT(bucket,storage_key) DO NOTHING;
     IF pg_database_size(current_database())>=db_cap THEN RAISE EXCEPTION 'Database operating quota'; END IF;
     INSERT INTO bulk_results VALUES(ordinal,candidate.id,candidate.catalog,'accepted',NULL,additional);
     RAISE NOTICE 'ACCEPTED % | additional bytes %',candidate.catalog,additional;
   EXCEPTION WHEN raise_exception OR integrity_constraint_violation OR insufficient_privilege OR data_exception THEN
     IF final_mode THEN RAISE; END IF;
     GET STACKED DIAGNOSTICS err=MESSAGE_TEXT,err_state=RETURNED_SQLSTATE;
     INSERT INTO bulk_results VALUES(ordinal,candidate.id,candidate.catalog,'deferred',left(err_state||': '||err,500),additional);
     RAISE NOTICE 'DEFERRED % | %',candidate.catalog,left(err,250);
   END;
 END LOOP;
 -- Full verification: every expected row and every existing business row.
 FOR table_spec IN SELECT * FROM bulk_tables ORDER BY ord LOOP
   target_name:=format('%I.%I',table_spec.sch,table_spec.tbl); relation:=target_name::regclass;
   SELECT string_agg(format('t.%I = k.%I',a.attname,a.attname),' AND ' ORDER BY key_col.ord) INTO predicate_sql
    FROM pg_constraint c CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY key_col(attnum,ord)
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=key_col.attnum WHERE c.conrelid=relation AND c.contype='p';
   SELECT count(*) INTO expected_count FROM bulk_expected b WHERE b.target=target_name;
   EXECUTE format('SELECT count(*) FROM bulk_expected b CROSS JOIN LATERAL jsonb_populate_record(NULL::%s,b.pk) k JOIN %s t ON %s WHERE b.target=$1 AND (to_jsonb(t)-ARRAY[''row_version'',''updated_at'']) IS NOT DISTINCT FROM b.expected',relation,relation,predicate_sql) INTO matched USING target_name;
   IF matched<>expected_count THEN RAISE EXCEPTION 'STOP: Final expected content %: %/%',target_name,matched,expected_count; END IF;
   EXECUTE format('SELECT count(*) FROM (SELECT content FROM bulk_protected WHERE target=$1 EXCEPT ALL SELECT to_jsonb(t)-ARRAY[''row_version'',''updated_at''] FROM %s t) missing_rows',relation) INTO missing USING format('%I.%I',table_spec.sch,table_spec.tbl);
   IF missing<>0 THEN RAISE EXCEPTION 'STOP: Existing business rows changed: %',target_name; END IF;
   -- Exact set reconciliation, including primary keys inside row JSON.
   EXECUTE format('SELECT count(*) FROM (SELECT to_jsonb(t)-ARRAY[''row_version'',''updated_at''] FROM %s t EXCEPT (SELECT content FROM bulk_protected WHERE target=$1 UNION SELECT expected FROM bulk_expected WHERE target=$2)) unexpected',relation) INTO missing USING target_name,target_name;
   IF missing<>0 THEN RAISE EXCEPTION 'STOP: Unexpected new business rows: %',target_name; END IF;
 END LOOP;
 IF EXISTS (SELECT content FROM bulk_protected WHERE target='branding_live' EXCEPT ALL SELECT to_jsonb(o) FROM private.media_branding_operations o)
   OR EXISTS (SELECT to_jsonb(o) FROM private.media_branding_operations o EXCEPT ALL SELECT content FROM bulk_protected WHERE target='branding_live') THEN
   RAISE EXCEPTION 'STOP: Live Branding history changed';
 END IF;
 IF (SELECT count(*) FROM public.listings)<>(cfg->>'baseline_listings')::bigint+(SELECT count(*) FROM bulk_results WHERE status='accepted')
   OR (SELECT count(*) FROM public.listings WHERE kind='rental')<>(cfg->>'baseline_rentals')::bigint
   OR (SELECT count(*) FROM public.listings WHERE kind='sale')<>(cfg->>'baseline_sales')::bigint+(SELECT count(*) FROM bulk_results WHERE status='accepted')
   OR EXISTS (SELECT 1 FROM public.listings WHERE publication_status<>'draft' OR deleted_at IS NOT NULL)
   OR EXISTS (SELECT 1 FROM public.machines WHERE publication_status<>'draft' OR deleted_at IS NOT NULL) THEN
   RAISE EXCEPTION 'STOP: Listing or publication scope changed';
 END IF;
 IF (SELECT count(*) FROM public.media_assets)<>(SELECT count(*) FROM bulk_files) OR EXISTS (
   SELECT 1 FROM bulk_files f WHERE NOT EXISTS (SELECT 1 FROM public.media_assets a WHERE a.id=f.asset_id AND a.storage_bucket=f.bucket
     AND a.storage_key=f.storage_key AND a.byte_size=f.bytes AND lower(a.sha256::text)=lower(f.sha256))) THEN
   RAISE EXCEPTION 'STOP: Final media identity mismatch';
 END IF;
 SELECT COALESCE(sum(bytes),0) INTO planned_bytes FROM bulk_files;
 IF planned_bytes>storage_cap OR pg_database_size(current_database())>=db_cap THEN RAISE EXCEPTION 'STOP: Final operating limits'; END IF;
 IF final_mode THEN
   IF (SELECT count(*) FROM bulk_results WHERE status='accepted')<>(SELECT count(*) FROM bulk_candidates)
      OR (SELECT count(*) FROM storage.objects)<>(SELECT count(*)+1 FROM bulk_files)
      OR (SELECT sum((metadata->>'size')::bigint) FROM storage.objects) IS DISTINCT FROM planned_bytes::numeric
      OR EXISTS (SELECT 1 FROM bulk_files f WHERE NOT EXISTS (SELECT 1 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
        WHERE o.bucket_id=f.bucket AND o.name=f.storage_key AND o.metadata->>'size'=f.bytes::text AND b.public IS FALSE)) THEN
     RAISE EXCEPTION 'STOP: Final physical Storage reconciliation failed';
   END IF;
 END IF;
 RAISE NOTICE 'BULK_CONTENT_AND_BASELINE_ASSERTIONS_PASS';
END
$bulk$;
SELECT 'BULK_RESULT:'||encode(convert_to(jsonb_build_object(
 'accepted',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY ord) FROM bulk_results r WHERE status='accepted'),'[]'::jsonb),
 'deferred',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY ord) FROM bulk_results r WHERE status='deferred'),'[]'::jsonb),
 'adjustments',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY target,pk,field) FROM bulk_adjustments a),'[]'::jsonb),
 'storage_bytes',(SELECT COALESCE(sum(bytes),0) FROM bulk_files),
 'machines',(SELECT count(*) FROM public.machines),
 'listings',(SELECT count(*) FROM public.listings),
 'media_assets',(SELECT count(*) FROM public.media_assets),
 'database_bytes',pg_database_size(current_database()),
 'fingerprint',__FINGERPRINT__
 )::text,'UTF8'),'hex');
__END__
'@
    [IO.File]::WriteAllText((Join-Path $temp 'engine.mjs'),$engine,[Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText((Join-Path $temp 'import.sql'),$importSql,[Text.UTF8Encoding]::new($false))
    if ($SelfTest) {
        & node (Join-Path $temp 'engine.mjs') --self-test
        if ($LASTEXITCODE -ne 0) { throw 'STOP: Offline self-test failed.' }
        return
    }
    Write-Host 'STAIGER BG BULK MIGRATION V1 - FREE PLAN' -ForegroundColor Cyan
    Write-Host 'Operational caps: 800,000,000 Storage bytes; 400,000,000 PostgreSQL bytes.'
    Write-Host 'Existing 164 rental listings remain protected; no publication or overwrite.'
    Write-Host 'Stop editing both local and Cloud catalogue during this run.'
    Write-Host 'No permanent writes before the explicit MIGRATE BULK approval.'
    $db = Read-Host 'Cloud PostgreSQL password' -MaskInput
    $key = Read-Host 'Cloud sb_secret_ key' -MaskInput
    if ([string]::IsNullOrWhiteSpace($db) -or $key -cnotmatch '^sb_secret_[A-Za-z0-9_-]+$') { throw 'STOP: Invalid credentials format.' }
    [Environment]::SetEnvironmentVariable('STAIGER_DB_PASSWORD',$db,'Process')
    [Environment]::SetEnvironmentVariable('STAIGER_CLOUD_SECRET',$key,'Process')
    Remove-Variable db,key -ErrorAction SilentlyContinue
    & node (Join-Path $temp 'engine.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'STOP: See the engine message and evidence. Do not delete the migration state.' }
}
finally {
    foreach ($name in $secretNames) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
    Remove-Variable db,key -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
