import test from "node:test";
import assert from "node:assert/strict";
import {showcasePages,showcaseSlots,isShowcasePage,isShowcaseSlot,slotsFor,showcaseKeyPattern} from "../../src/lib/site-content/showcase.ts";
import {defaultPages} from "../../src/lib/site-content/defaults.ts";
import {parsePageContent} from "../../src/lib/site-content/model.ts";

test("showcase slots are distinct and scoped to their page",()=>{
 assert.equal(showcaseSlots.length,12);
 assert.equal(new Set(showcaseSlots).size,12);
 for(const page of showcasePages) {
  assert.ok(isShowcasePage(page));
  assert.equal(slotsFor(page).length,4);
  for(const slot of slotsFor(page))assert.ok(isShowcaseSlot(slot)&&slot.startsWith(page+"-"));
 }
 assert.equal(isShowcasePage("about"),false);
 assert.equal(isShowcaseSlot("../secret"),false);
});
test("photo paths and multilingual drafts are valid",()=>{
 assert.ok(showcaseKeyPattern.test("showcase/12345678-1234-1234-1234-123456789abc.webp"));
 assert.equal(showcaseKeyPattern.test("showcase/../secret.webp"),false);
 for(const page of showcasePages)assert.ok(parsePageContent(defaultPages[page]));
});
