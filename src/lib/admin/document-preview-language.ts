import type {Locale} from "../../config/locales.ts";
import {quotePreviewLanguage,type QuotePreviewLanguage} from "./quote-preview-language.ts";
export const documentLanguageByLocale:Record<Locale,QuotePreviewLanguage>={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"};
export function documentPreviewLanguage(value:unknown,admin:Locale):QuotePreviewLanguage {
 return quotePreviewLanguage(value,documentLanguageByLocale[admin]);
}
export function documentLocale(language:string):Locale {
 const entry=Object.entries(documentLanguageByLocale).find(([,v])=>v===language);
 return entry?entry[0] as Locale:"bg";
}
