"use client";
import {useEffect,useState} from "react";
import {createPortal} from "react-dom";
import {usePathname} from "next/navigation";
import {sectionForPath,validBranding,type BrandingSettings} from "./branding";

type Frame={id:number;left:number;top:number;width:number;height:number;clip:string};
export function PublicBranding(){
 const path=usePathname();
 const [config,setConfig]=useState<{settings:BrandingSettings;version:number}|null>(null);
 const [frames,setFrames]=useState<Frame[]>([]);
 useEffect(()=>{
  let live=true;
  fetch("/api/site-branding",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{
   if(live)setConfig(data&&validBranding(data.settings)?data:null);
  }).catch(()=>{if(live)setConfig(null);});
  return()=>{live=false;};
 },[path]);
 useEffect(()=>{
  const section=sectionForPath(path);
  if(!config?.settings.enabled||!section||!config.settings.sections.includes(section))return;
  let raf=0,previous="",alive=true;
  const ids=new WeakMap<HTMLImageElement,number>();let next=0;
  const measure=()=>{
   raf=0;if(!alive)return;
   const result:Frame[]=[];
   for(const img of document.querySelectorAll<HTMLImageElement>("img")){
    if(img.closest("[data-public-branding],header,footer,nav,dialog,[role=dialog],.brand-wordmark")||
     /logo|brand-mark|icon/i.test(img.currentSrc||img.src)||!img.complete||!img.naturalWidth)continue;
    const r=img.getBoundingClientRect();
    if(r.width<160||r.height<90||getComputedStyle(img).visibility==="hidden")continue;
    let left=Math.max(r.left,0),top=Math.max(r.top,0),right=Math.min(r.right,window.innerWidth),bottom=Math.min(r.bottom,window.innerHeight);
    for(let p=img.parentElement;p&&p!==document.body;p=p.parentElement){
     const style=getComputedStyle(p),box=p.getBoundingClientRect();
     if(style.overflowX!=="visible"){left=Math.max(left,box.left);right=Math.min(right,box.right);}
     if(style.overflowY!=="visible"){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom);}
    }
    if(right<=left||bottom<=top)continue;
    let id=ids.get(img);if(id===undefined){id=next++;ids.set(img,id);}
    const n=(v:number)=>Math.round(v*10)/10;
    result.push({id,left:n(r.left),top:n(r.top),width:n(r.width),height:n(r.height),
     clip:`inset(${n(top-r.top)}px ${n(r.right-right)}px ${n(r.bottom-bottom)}px ${n(left-r.left)}px)`});
   }
   const signature=JSON.stringify(result);
   if(signature!==previous){previous=signature;setFrames(result);}
  };
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(measure);};
  const observer=new MutationObserver(records=>{
   if(records.some(r=>{
    const el=r.target instanceof Element?r.target:r.target.parentElement;
    if(el?.closest("[data-public-branding]"))return false;
    return r.type==="attributes"||Array.from(r.addedNodes).some(n=>n instanceof Element&&!n.matches("[data-public-branding]"));
   }))schedule();
  });
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["src","srcset"]});
  window.addEventListener("scroll",schedule,true);window.addEventListener("resize",schedule);
  document.addEventListener("load",schedule,true);schedule();
  return()=>{alive=false;observer.disconnect();cancelAnimationFrame(raf);window.removeEventListener("scroll",schedule,true);
   window.removeEventListener("resize",schedule);document.removeEventListener("load",schedule,true);};
 },[config,path]);
 const section=sectionForPath(path);
 if(!config?.settings.enabled||!section||!config.settings.sections.includes(section)||typeof document==="undefined")return null;
 const s=config.settings;
 const placement=s.position==="center"?{left:"50%",top:"50%",transform:"translate(-50%,-50%)"}:{
  ...(s.position.endsWith("left")?{left:s.margin+"%"}:{right:s.margin+"%"}),
  ...(s.position.startsWith("top")?{top:s.margin+"%"}:{bottom:s.margin+"%"})
 };
 return createPortal(<div data-public-branding="" aria-hidden="true" style={{pointerEvents:"none"}}>
  {frames.map(f=><div key={f.id} style={{position:"fixed",pointerEvents:"none",zIndex:1,left:f.left,top:f.top,width:f.width,height:f.height,clipPath:f.clip,overflow:"hidden"}}>
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={"/api/site-branding/logo?v="+config.version} alt="" style={{position:"absolute",width:s.size+"%",height:"auto",maxHeight:"35%",objectFit:"contain",opacity:s.opacity/100,...placement}}/>
  </div>)}
 </div>,document.body);
}
