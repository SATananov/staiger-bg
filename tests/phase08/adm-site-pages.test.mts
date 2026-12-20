import test from "node:test";
import assert from "node:assert/strict";
import {pageSlugs,pageLocales,parsePageContent,parsePageText,isPageSlug} from "../../src/lib/site-content/model.ts";
import {defaultPages} from "../../src/lib/site-content/defaults.ts";

test("all website drafts contain valid text in every language",()=>{
 for(const slug of pageSlugs) {
  assert.ok(isPageSlug(slug));
  assert.ok(parsePageContent(defaultPages[slug]));
  for(const locale of pageLocales) assert.equal(defaultPages[slug][locale].sections.length,slug==="about"?7:3);
 }
});
test("reject incomplete translations, blank text and invalid sections",()=>{
 assert.equal(isPageSlug("../about"),false);
 assert.equal(parsePageContent({...defaultPages.about,en:null}),null);
 assert.equal(parsePageText({title:" ",lead:"Text",sections:[]}),null);
 assert.equal(parsePageText({...defaultPages.about.bg,sections:[{heading:"x",body:"y"}]}),null);
 assert.equal(parsePageText({...defaultPages.about.bg,title:"x".repeat(161)}),null);
});
