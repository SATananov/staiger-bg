"use client";

/* eslint @next/next/no-img-element: off -- The same-origin endpoint authorizes access and redirects to a short-lived private thumbnail. */

import { useEffect, useRef, useState } from "react";
import styles from "@/app/admin/admin.module.css";

export function CataloguePhotoPreview({ src, alt, compact = false }: { src: string; alt: string; compact?: boolean }) {
  return <DeferredPhoto key={src} src={src} alt={alt} compact={compact}/>;
}

function DeferredPhoto({src,alt,compact}:{src:string;alt:string;compact:boolean}) {
  const container=useRef<HTMLSpanElement>(null);
  const [visible,setVisible]=useState(false);
  const [unavailable,setUnavailable]=useState(false);
  useEffect(()=>{
    const node=container.current;
    if(!node)return;
    if(!("IntersectionObserver" in window)){const frame=requestAnimationFrame(()=>setVisible(true));return ()=>cancelAnimationFrame(frame);}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){setVisible(true);observer.disconnect();}
    },{rootMargin:"150px"});
    observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  const imageClass=compact?styles.catalogueThumbImage:styles.machineCardPreviewImage;
  return <span ref={container} className={imageClass}>
    {unavailable?<span className={compact?styles.catalogueThumbFallback:styles.machineCardPreviewFallback} role="status">Снимката временно не е достъпна</span>
      :visible?<img className={imageClass} src={src} alt={alt} decoding="async" onError={()=>setUnavailable(true)}/>
      :<span aria-label={alt} role="img"/>}
  </span>;
}
