"use client";
import { useEffect, useRef, useState } from "react";
import { readBatchedCover } from "@/services/cloud-catalog/batched-covers";
import type { Locale } from "@/config/locales";
import type { EquipmentCategory, Machine, MachineImage } from "@/types/equipment";
import { CategoryCollection, MachineCollection } from "@/components/catalog/public-catalog-collections";

// Bound concurrent requests across collections on the page.
let active=0;
const waiting:Array<()=>void>=[];
async function schedule<T>(task:()=>Promise<T>):Promise<T> {
  if(active<4) active++; else await new Promise<void>(resolve=>waiting.push(resolve));
  try { return await task(); }
  finally { const next=waiting.shift(); if(next) next(); else active--; }
}

function useCovers(candidates:Record<string,string[]>) {
  const root=useRef<HTMLDivElement>(null);
  const [images,setImages]=useState<Record<string,MachineImage>>({});
  const signature=JSON.stringify(candidates);
  useEffect(()=>{
    const element=root.current;
    if(!element) return;
    const groups:Record<string,string[]>=JSON.parse(signature);
    const started=new Set<string>();
    const requests=new Map<string,Promise<MachineImage|null>>();
    let stopped=false;
    const read=(id:string)=>{
      let request=requests.get(id);
      if(!request) {
        request=readBatchedCover(id).catch(()=>schedule(async()=>{
          if(stopped) return null;
          const response=await fetch("/api/public-catalog-cover/"+encodeURIComponent(id),{cache:"no-store"});
          if(!response.ok) throw Error("Cover unavailable");
          const data=await response.json() as {image:MachineImage|null};
          return data.image;
        })).catch(()=>null);
        requests.set(id,request);
      }
      return request;
    };
    const load=(key:string)=>{
      if(stopped||started.has(key)||!Object.hasOwn(groups,key)) return;
      started.add(key);
      void (async()=>{
        for(const id of groups[key]) {
          if(stopped) return;
          const image=await read(id);
          if(stopped) return;
          if(image) {
            // Cards use the approved thumbnail. Full galleries remain on the detail page.
            const cover={...image,src:image.thumbnailSrc||image.src};
            setImages(previous=>({...previous,[key]:cover}));
            return;
          }
        }
      })();
    };
    const observer=typeof IntersectionObserver==="undefined"?null:new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting) {
        const node=entry.target as HTMLElement;
        observer?.unobserve(node);
        if(node.dataset.cloudCover) load(node.dataset.cloudCover);
      }
    },{rootMargin:"200px"});
    const observe=()=>{
      for(const node of element.querySelectorAll<HTMLElement>("[data-cloud-cover]")) {
        if(observer) observer.observe(node);
        else if(node.dataset.cloudCover) load(node.dataset.cloudCover);
      }
    };
    observe();
    // The cards/table switch replaces the observed elements.
    const mutations=new MutationObserver(observe);
    mutations.observe(element,{childList:true,subtree:true});
    return ()=>{stopped=true;observer?.disconnect();mutations.disconnect();};
  },[signature]);
  return {root,images};
}

export function DeferredCloudCategories({categories,candidates,locale,className="",catalogOnly=false}:{
  categories:EquipmentCategory[];candidates:Record<string,string[]>;locale:Locale;className?:string;catalogOnly?:boolean
}) {
  const {root,images}=useCovers(candidates);
  return <div ref={root}><CategoryCollection locale={locale} className={className} catalogOnly={catalogOnly} categories={categories.map(c=>{
    const image=images[c.kind+":"+c.id];
    return image?{...c,gallery:[{...image,alt:c.name}]}:c;
  })}/></div>;
}

export function DeferredCloudMachines({machines,locale,className="",catalogOnly=false}:{
  machines:Machine[];locale:Locale;className?:string;catalogOnly?:boolean
}) {
  const candidates=Object.fromEntries(machines.map(m=>[m.id,[m.id]]));
  const {root,images}=useCovers(candidates);
  return <div ref={root}><MachineCollection locale={locale} className={className} catalogOnly={catalogOnly} machines={machines.map(m=>
    images[m.id]?{...m,images:[{...images[m.id],alt:m.title}]}:m
  )}/></div>;
}
