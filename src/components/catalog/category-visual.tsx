"use client";
import Image from "next/image";
import { useState } from "react";
import type { MachineImage } from "@/types/equipment";
import { BrandPlaceholder, Watermark } from "@/components/shared/visuals";
import { normalizePublicVisualVariant, shouldUsePublicWatermark } from "@/services/public-visuals";
import { resolveCatalogCategoryImage } from "@/services/industrial-catalog";

export function categorySymbol(slug:string):string {
  const s=slug.toLowerCase();
  if (/car|auto|avtomobil|dzip|suv|vehicle|van|bus|koli/.test(s) && !/kran|crane|vish|lift/.test(s)) return "car";
  if (/crane|kran/.test(s)) return "crane";
  if (/scissor|nojich|nozhich/.test(s)) return "scissor";
  if (/fork|motokar|telehandler|tovarach/.test(s)) return "fork";
  if (/truck|kamion|trailer|remarke|transport|vlekach/.test(s)) return "truck";
  if (/lift|vish|platform|boom/.test(s)) return "lift";
  return "equipment";
}
export function CategoryIcon({slug}:{slug:string}) {
  const symbol=categorySymbol(slug);
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {symbol==="car"?<><path d="M4 20v-5l4-2 4-6h10l5 7 2 2v4H4zM10 13h16M15 8l-3 5"/><circle cx="9" cy="21" r="3"/><circle cx="24" cy="21" r="3"/></>:
    symbol==="scissor"?<><path d="M5 24h22v4H5zM7 5h18v4H7zM10 10l12 13M22 10L10 23M12 16l8 7M20 16l-8 7"/></>:
    symbol==="crane"?<><path d="M3 23h26v4H3zM10 23l4-16 13 3-10 3-3 10M26 10v7l-3 2"/><circle cx="8" cy="28" r="2"/><circle cx="24" cy="28" r="2"/></>:
    symbol==="fork"?<><path d="M4 22h15V10h-8l-3 9H4zM21 7v17h8M24 7v14h5"/><circle cx="9" cy="23" r="3"/><circle cx="17" cy="23" r="3"/></>:
    symbol==="truck"?<><path d="M3 9h17v14H3zM20 14h5l4 5v4h-9"/><circle cx="9" cy="24" r="3"/><circle cx="24" cy="24" r="3"/></>:
    symbol==="lift"?<><path d="M4 24h17v4H4zM12 24l-3-7 12-9 3 3-10 8 3 5M21 4h8v6h-8z"/><circle cx="8" cy="28" r="2"/><circle cx="18" cy="28" r="2"/></>:
    <><path d="M5 10l11-6 11 6v13l-11 6-11-6zM5 10l11 6 11-6M16 16v13"/></>}
  </svg>;
}
export function CategoryVisual({image:primary,catalogOnly=false}:{slug:string;image?:MachineImage;catalogOnly?:boolean}) {
  const [failed,setFailed]=useState<string[]>([]);
  const image=resolveCatalogCategoryImage(primary,failed,catalogOnly);
  if (!image) return <BrandPlaceholder/>;
  const watermark=shouldUsePublicWatermark(image,"auto");
  return <div className="category-cover" data-public-visual-variant={normalizePublicVisualVariant(image)??"default"} data-public-watermark={watermark?"on":"off"}>
    <Image src={image.src} alt={image.alt} fill sizes="(max-width: 600px) 50vw, (max-width: 1023px) 45vw, 25vw" unoptimized={image.src.endsWith(".svg")||image.src.startsWith("/api/legacy-catalog-image/")||image.src.startsWith("/api/public-catalog-media/")} className="visual-photo" onError={()=>setFailed(previous=>previous.includes(image.src)?previous:[...previous,image.src])}/>
    {watermark&&<Watermark/>}
  </div>;
}
