import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { studioVersionKey,studioVersionObjectKey,decodeStoredMask,canSaveStudioOutput } from "../../src/services/media/studio-version-identity.ts";
import { sha256 } from "../../src/services/media/object-path.ts";
import { DEFAULT_STUDIO_SETTINGS } from "../../src/services/media/studio-preview-settings.ts";
const png=await sharp(Buffer.from([0,255,140,20]),{raw:{width:2,height:2,channels:1}}).toColourspace("b-w").png().toBuffer();
const other=await sharp(Buffer.from([255,0,100,60]),{raw:{width:2,height:2,channels:1}}).toColourspace("b-w").png().toBuffer();
const input={machineId:"123e4567-e89b-42d3-a456-426614174000",sourceId:"123e4567-e89b-42d3-a456-426614174001",sourceSha256:"a".repeat(64),logoSha256:"b".repeat(64),outputSha256:"c".repeat(64),mode:"fast" as const,settings:{...DEFAULT_STUDIO_SETTINGS},baseMask:png,editedMask:null as Buffer|null};
const read=(path:string)=>readFile(new URL(`../../${path}`,import.meta.url),"utf8");
test("studio version identity is deterministic, scoped to machine/source, and includes both masks and renderer settings",()=>{
 const key=studioVersionKey(input);assert.equal(key,studioVersionKey({...input,settings:{...input.settings}}));
 for(const change of [{machineId:"123e4567-e89b-42d3-a456-426614174002"},{sourceId:"123e4567-e89b-42d3-a456-426614174003"},{sourceSha256:"d".repeat(64)},{logoSha256:"e".repeat(64)},{outputSha256:"f".repeat(64)},{mode:"hybrid" as const},{baseMask:other},{editedMask:other},{settings:{...input.settings,position:"bl" as const}},{settings:{...input.settings,includeLogo:false}}])assert.notEqual(key,studioVersionKey({...input,...change}));
 assert.equal(studioVersionObjectKey(input.sourceId,key),`studio/${input.sourceId}/${key}.webp`);assert.throws(()=>studioVersionObjectKey("../originals",key));assert.throws(()=>studioVersionKey({...input,baseMask:Buffer.alloc(7)}));
});
test("stored PNG decode verifies canonical encoding, byte bounds, signature and SHA-256",()=>{
 const digest=sha256(png),encoded=png.toString("base64");assert.deepEqual(decodeStoredMask(encoded,digest),png);
 for(const [v,h] of [[encoded,"a".repeat(64)],[encoded+"\n",digest],["eA==",sha256(Buffer.from("x"))],[null,digest],[encoded,null]])assert.throws(()=>decodeStoredMask(v,h));
});
test("save requires the exact approved output digest and editor dimensions",()=>{
 assert.equal(canSaveStudioOutput(input.outputSha256,input.outputSha256,620,300),true);
 assert.equal(canSaveStudioOutput("d".repeat(64),input.outputSha256,620,300),false);
 assert.equal(canSaveStudioOutput(undefined,input.outputSha256,620,300),false);
 assert.equal(canSaveStudioOutput(input.outputSha256,input.outputSha256,2001,2000),false);
});
test("route requires explicit opt-in, authorization and existing mask for save; reopen bypasses inference (source contract)",async()=>{
 const route=await read("src/app/api/admin/media-studio/studio-preview/route.ts");
 assert.ok(route.indexOf('requireRequestAccess("content:draft")')<route.indexOf('persistStudioVersion({'));
 assert.match(route,/persistence && !studioPersistenceEnabled\(\)/);assert.match(route,/persistence === "save" && \(!token \|\| body\.confirmReview !== true/);
 assert.ok(route.indexOf('reopenStudioVersion({')<route.indexOf('segmentStudioLocally({'));assert.match(route,/const baseMask = mask/);assert.match(route,/previewSha:body\.previewSha256/);
});
test("persistence validates the approved result before reservation, verifies Storage before completion and opens exact scoped version (source contract)",async()=>{
 const service=await read("src/services/media/studio-version-persistence.ts");
 assert.match(service,/process\.env\.STAIGER_STUDIO_PERSISTENCE === "enabled"/);
 assert.ok(service.indexOf("canSaveStudioOutput(input.previewSha")<service.indexOf('rpc("phase123b3_reserve_studio_version"'));
 assert.ok(service.indexOf("uploadAndVerifyBrandingObject({")<service.indexOf('rpc("phase123b3_complete_studio_version"'));
 assert.match(service,/row\.storage_key!==objectKey/);assert.match(service,/phase123b3_open_studio_version/);assert.match(service,/decodeStoredMask\(row\.base_png,row\.base_sha256\)/);assert.match(service,/published:false/);
});
test("SQL candidate uses private scoped immutable recipes, guarded role helper and service-only mutation grants (static contract, not execution)",async()=>{
 const sql=await read("docs/database-review/20261216000200_m123b3_studio_persistence.sql");
 assert.match(sql,/ALTER TABLE private\.studio_editable_versions ENABLE ROW LEVEL SECURITY/);assert.match(sql,/REVOKE ALL ON private\.studio_editable_versions FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/private\.user_has_role\(p_actor_id,'owner'\)/);assert.match(sql,/private\.user_has_role\(v_operation\.actor_id,'owner'\)/);assert.match(sql,/phase_foundation_studio_operation_guard/);
 assert.match(sql,/r\.machine_id=p_machine_id AND r\.source_id=p_source_id/);assert.match(sql,/phase122_authorized_studio_preview/);assert.match(sql,/storage\.buckets WHERE id='machine-images' AND NOT public/);
 assert.match(sql,/'draft',false,'machine-images'/);assert.match(sql,/operation_state='completed'/);
 assert.doesNotMatch(sql,/GRANT EXECUTE ON FUNCTION public\.phase123b3_(?:reserve|complete)[^;]*TO authenticated/);
 assert.doesNotMatch(sql,/INSERT INTO public\.machine_media|UPDATE public\.machine_media|CREATE OR REPLACE FUNCTION public\.phase121_|DROP POLICY|ALTER POLICY/);
});
