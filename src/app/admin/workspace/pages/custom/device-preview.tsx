"use client";
import {useEffect,useRef,useState} from "react";
import type {Locale} from "@/config/locales";
import type {CustomContent} from "@/lib/custom-pages/model";
import {PageView} from "@/lib/custom-pages/renderer";
import styles from "./device-preview.module.css";
export function DevicePreview({content,locale}:{content:CustomContent;locale:Locale}){
 const [device,setDevice]=useState<"desktop"|"phone">("desktop");
 const host=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null);
 const [size,setSize]=useState({scale:1,height:0});
 const width=device==="desktop"?1100:390;
 useEffect(()=>{
  const outer=host.current,inner=frame.current;
  if(!outer||!inner)return;
  function measure(){
   if(!outer||!inner)return;
   const scale=Math.min(1,outer.clientWidth/width);
   const height=inner.offsetHeight*scale;
   setSize(old=>Math.abs(old.scale-scale)<0.001&&Math.abs(old.height-height)<1?old:{scale,height});
  }
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(outer);observer.observe(inner);
  return ()=>observer.disconnect();
 },[width]);
 return <div className={styles.preview}>
  <div className={styles.controls} role="group" aria-label="Размер на прегледа">
   <button type="button" aria-pressed={device==="desktop"} onClick={()=>setDevice("desktop")}>Компютър</button>
   <button type="button" aria-pressed={device==="phone"} onClick={()=>setDevice("phone")}>Телефон</button>
  </div>
  <div ref={host} className={styles.host}>
   <div className={styles.viewport} style={{width:width*size.scale,height:size.height||undefined}}>
    <div ref={frame} className={styles.frame} style={{width,transform:"scale("+size.scale+")"}}>
     <PageView content={content} locale={locale} preview/>
    </div>
   </div>
  </div>
  <small className={styles.note}>{device==="desktop"?"Компютър · 1100 px":"Телефон · 390 px"} · мащабирано до панела</small>
 </div>;
}
