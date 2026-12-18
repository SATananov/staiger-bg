"use client";
import Image from "next/image";
import {useEffect,useState} from "react";
import type {Locale} from "@/config/locales";
import {Watermark} from "@/components/visuals";
import styles from "./about-page.module.css";

const caption={bg:"Представителна снимка от каталога",en:"Representative catalogue photograph",el:"Ενδεικτική φωτογραφία καταλόγου",sr:"Reprezentativna fotografija iz kataloga"};
type Photo={src:string;watermark:boolean};
export function AboutVisual({locale}:{locale:Locale}) {
 const [photo,setPhoto]=useState<Photo|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-about-image",{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():null)
   .then((data:{image?:Photo}|null)=>{
    const image=data?.image;
    if(image&&typeof image.src==="string"&&/^\/api\/(public-catalog-media|legacy-catalog-image)\//.test(image.src))setPhoto(image);
   }).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 if(!photo||failed)return null;
 return <figure className={styles.photo}>
  <div className={styles.photoFrame}>
   <Image src={photo.src} alt={caption[locale]} fill unoptimized sizes="(max-width: 800px) 100vw, 42vw" onError={()=>setFailed(true)}/>
   {photo.watermark&&<Watermark/>}
  </div>
  <figcaption>{caption[locale]}</figcaption>
 </figure>;
}
