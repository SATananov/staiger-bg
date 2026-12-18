import test from "node:test";
import assert from "node:assert/strict";
import {photoSlots,isPhotoSlot,photoKeyPattern} from "../../src/lib/site-content/photo-slots.ts";
test("only the three intended card slots are accepted",()=>{
 assert.deepEqual(photoSlots,["office","service","transport"]);
 for(const slot of photoSlots)assert.ok(isPhotoSlot(slot));
 assert.equal(isPhotoSlot("../office"),false);
});
test("storage keys cannot escape the about prefix",()=>{
 assert.ok(photoKeyPattern.test("about/12345678-1234-1234-1234-123456789abc.webp"));
 assert.equal(photoKeyPattern.test("about/../private.webp"),false);
});
