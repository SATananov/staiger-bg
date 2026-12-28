export const quotePreviewLanguages=["bg-BG","en-GB","el-GR","sr-Latn-RS"] as const;
export type QuotePreviewLanguage=typeof quotePreviewLanguages[number];
export function quotePreviewLanguage(value:unknown,fallback:string):QuotePreviewLanguage{
 return quotePreviewLanguages.find(language=>language===value)
  ??quotePreviewLanguages.find(language=>language===fallback)??"bg-BG";
}
