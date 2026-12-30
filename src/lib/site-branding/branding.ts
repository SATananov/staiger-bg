export const brandSections=["home","rentals","sales","service","transport","projects","about","contacts"] as const;
export type BrandSection=typeof brandSections[number];
export type BrandingSettings={enabled:boolean;sections:BrandSection[];position:"top-left"|"top-right"|"bottom-left"|"bottom-right"|"center"|"custom";x?:number;y?:number;size:number;opacity:number;margin:number};
export const defaultBranding:BrandingSettings={enabled:false,sections:[...brandSections],position:"bottom-right",size:18,opacity:80,margin:4};
export function validBranding(v:unknown):v is BrandingSettings{
 if(!v||typeof v!=="object")return false;
 const s=v as BrandingSettings;
 return typeof s.enabled==="boolean"&&Array.isArray(s.sections)&&s.sections.every(k=>brandSections.includes(k))&&
 ["top-left","top-right","bottom-left","bottom-right","center","custom"].includes(s.position)&&
 (s.position!=="custom"||(Number.isFinite(s.x)&&Number.isFinite(s.y)&&Number(s.x)>=0&&Number(s.x)<=100&&Number(s.y)>=0&&Number(s.y)<=100))&&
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

export function brandingPlacement(s:BrandingSettings){
 if(s.position==="custom"){
  const x=s.x??50,y=s.y??50;
  return {left:x+"%",top:y+"%",transform:`translate(-${x}%, -${y}%)`};
 }
 if(s.position==="center")return {left:"50%",top:"50%",transform:"translate(-50%,-50%)"};
 return {
  ...(s.position.endsWith("left")?{left:s.margin+"%"}:{right:s.margin+"%"}),
  ...(s.position.startsWith("top")?{top:s.margin+"%"}:{bottom:s.margin+"%"})
 };
}