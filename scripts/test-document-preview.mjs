import test from "node:test";
import assert from "node:assert/strict";
import {documentPreviewLanguage,documentLocale} from "../src/lib/admin/document-preview-language.ts";
import {prepareKnownText} from "../src/lib/admin/document-preview-text.ts";
import {serviceDocumentLabel} from "../src/lib/admin/service-document-labels.ts";
import {getQuoteLabels} from "../src/lib/admin/quote-labels.ts";
import {rentalWords} from "../src/lib/admin/rental-document-labels.ts";
const languages=["bg-BG","en-GB","el-GR","sr-Latn-RS"];
test("preview language uses valid selection or admin fallback",()=>{
 assert.equal(documentPreviewLanguage("el-GR","en"),"el-GR");
 assert.equal(documentPreviewLanguage("invalid","sr"),"sr-Latn-RS");
 assert.equal(documentLocale("unknown"),"bg");
});
test("known presets translate locally, arbitrary text remains unchanged",()=>{
 assert.equal(prepareKnownText("Без видими повреди","el-GR"),"Χωρίς ορατές ζημιές");
 assert.equal(prepareKnownText("Custom customer text","sr-Latn-RS"),"Custom customer text");
});
for(const language of languages)test("system labels "+language,()=>{
 assert.ok(getQuoteLabels(language).title);
 assert.ok(rentalWords(language).types.contract);
 assert.ok(serviceDocumentLabel("Сервизен отчет",language));
 if(language!=="bg-BG")assert.notEqual(serviceDocumentLabel("Сервизен отчет",language),"Сервизен отчет");
});
