import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { paintMask, maskPoint, pushMaskHistory, validEditorDimensions, MAX_EDITOR_HISTORY_BYTES } from "../../src/services/media/studio-mask-edit.ts";
import { normalizeEditedMask } from "../../src/services/media/studio-mask-png.ts";
const restore = {tool:"restore",size:3,strength:100,softness:0} as const;
test("restore and remove change alpha only and preserve the original AI baseline",()=>{
 const baseline=new Uint8ClampedArray(25), mask=baseline.slice();
 paintMask(mask,5,5,{x:2,y:2},{x:2,y:2},restore);
 assert.equal(mask[12],255);assert.equal(mask[0],0);assert.ok(baseline.every(x=>x===0));
 paintMask(mask,5,5,{x:2,y:2},{x:2,y:2},{...restore,tool:"remove"});assert.ok(mask.every(x=>x===0));
});
test("continuous strokes, feather and fractional strength",()=>{
 const m=new Uint8ClampedArray(100);paintMask(m,10,10,{x:1,y:5},{x:8,y:5},{...restore,size:4,strength:50,softness:100});
 for(let x=1;x<=8;x++)assert.equal(m[50+x],128);
 assert.equal(m[40+4],64);assert.equal(m[30+4],0);
});
test("zoomed and scrolled canvas coordinates are mapped to original pixels",()=>{
 assert.deepEqual(maskPoint(150,80,{left:-50,top:-20,width:400,height:200},200,100),{x:100,y:50});
 assert.deepEqual(maskPoint(-100,999,{left:0,top:0,width:400,height:200},200,100),{x:0,y:99});
 assert.equal(validEditorDimensions(2000,2000),true);assert.equal(validEditorDimensions(2001,2000),false);
});
test("undo snapshots are independent, count and memory bounded",()=>{
 const history:Uint8ClampedArray[]=[];const m=new Uint8ClampedArray(1_000_000);
 for(let i=0;i<35;i++){m[0]=i;pushMaskHistory(history,m);}
 assert.ok(history.length*m.byteLength<=MAX_EDITOR_HISTORY_BYTES);assert.equal(history.at(-1)?.[0],34);m[0]=0;assert.equal(history.at(-1)?.[0],34);
});
async function png(w:number,h:number,data:Buffer,channels:1|3|4=1){return sharp(data,{raw:{width:w,height:h,channels}}).png().toBuffer();}
test("edited grayscale PNG roundtrips without changing base AI mask",async()=>{
 const base=await png(2,2,Buffer.from([0,10,100,255]));const before=Buffer.from(base);
 const edit=await png(2,2,Buffer.from([255,127,0,23]));
 const result=await normalizeEditedMask(edit.toString("base64"),base);
 assert.deepEqual(await sharp(result).toColourspace("b-w").raw().toBuffer(),Buffer.from([255,127,0,23]));assert.deepEqual(base,before);
});
test("rejects malformed, colored, transparent and wrong-size edited masks",async()=>{
 const base=await png(2,2,Buffer.alloc(4));
 for(const val of [null,"not a png",Buffer.from("hello").toString("base64"),(await png(1,1,Buffer.alloc(1))).toString("base64"),(await png(2,2,Buffer.from([255,0,0,0,0,0,0,0,0,0,0,0]),3)).toString("base64"),(await png(2,2,Buffer.alloc(16),4)).toString("base64")])await assert.rejects(normalizeEditedMask(val,base));
});
test("editor requests reuse scoped cache after authorization and never overwrite AI mask (source contract)",async()=>{
 const route=await readFile(new URL("../../src/app/api/admin/media-studio/studio-preview/route.ts",import.meta.url),"utf8");
 assert.ok(route.indexOf('requireRequestAccess("content:draft")')<route.indexOf('if (editorAction === "read")'));
 assert.ok(route.indexOf('cache.get(token, scope)')<route.indexOf('if (editorAction === "read")'));
 assert.match(route,/if \(editorAction && !token\)/);assert.match(route,/normalizeEditedMask\(body.editedMask, mask\)/);assert.equal((route.match(/cache\.put\(/g)||[]).length,2);assert.match(route,/cache\.put\(\{\.\.\.scope,mode:restored\.aiMode\},restored\.baseMask\)/);
 assert.match(route,/editorAction === "apply" \? MAX_EDITOR_JSON_BYTES : 4096/);
});
