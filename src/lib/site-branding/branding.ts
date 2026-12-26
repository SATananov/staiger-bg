export const brandSections=["home","rentals","sales","service","transport","projects","about","contacts"] as const;
export type BrandSection=typeof brandSections[number];
export type BrandingSettings={enabled:boolean;sections:BrandSection[];position:"top-left"|"top-right"|"bottom-left"|"bottom-right"|"center";size:number;opacity:number;margin:number};
export const defaultBranding:BrandingSettings={enabled:false,sections:[...brandSections],position:"bottom-right",size:18,opacity:80,margin:4};
export function validBranding(v:unknown):v is BrandingSettings{
 if(!v||typeof v!=="object")return false;
 const s=v as BrandingSettings;
 return typeof s.enabled==="boolean"&&Array.isArray(s.sections)&&s.sections.every(k=>brandSections.includes(k))&&
 ["top-left","top-right","bottom-left","bottom-right","center"].includes(s.position)&&
 Number.isInteger(s.size)&&s.size>=5&&s.size<=40&&Number.isInteger(s.opacity)&&s.opacity>=10&&s.opacity<=100&&
 Number.isInteger(s.margin)&&s.margin>=0&&s.margin<=15;
}
export function sectionForPath(path:string):BrandSection|null{
 const parts=path.split("/").filter(Boolean);
 if(!["bg","en","el","sr"].includes(parts[0]??""))return null;
 const section=parts[1]??"home";
 return (brandSections as readonly string[]).includes(section)?section as BrandSection:null;
}
export type BrandingRecord={settings:BrandingSettings;logoKey:string|null;version:number;publishedVersion:number|null;published?:boolean;draft?:boolean};
