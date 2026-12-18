export const pageSlugs = ["about","service","transport","projects"] as const;
export const pageLocales = ["bg","en","el","sr"] as const;
export type PageSlug = typeof pageSlugs[number];
export type PageLocale = typeof pageLocales[number];
export type PageText = {title:string;lead:string;sections:{heading:string;body:string}[]};
export type PageContent = Record<PageLocale,PageText>;
export const isPageSlug = (v:string):v is PageSlug => (pageSlugs as readonly string[]).includes(v);
export function parsePageText(value:unknown):PageText|null {
 if(!value||typeof value!=="object") return null;
 const v=value as Record<string,unknown>;
 const clean=(x:unknown,max:number)=>typeof x==="string"&&x.trim().length>0&&x.trim().length<=max?x.trim():null;
 const title=clean(v.title,160),lead=clean(v.lead,1200);
 if(!title||!lead||!Array.isArray(v.sections)||![3,7].includes(v.sections.length)) return null;
 const sections:PageText["sections"]=[];
 for(const raw of v.sections) {
  if(!raw||typeof raw!=="object") return null;
  const heading=clean(raw.heading,160),body=clean(raw.body,3000);
  if(!heading||!body) return null;
  sections.push({heading,body});
 }
 return {title,lead,sections};
}
export function parsePageContent(value:unknown):PageContent|null {
 if(!value||typeof value!=="object") return null;
 const result={} as PageContent;
 for(const locale of pageLocales) {
  const page=parsePageText((value as Record<string,unknown>)[locale]);
  if(!page) return null;
  result[locale]=page;
 }
 return result;
}
