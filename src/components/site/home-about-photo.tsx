"use client";
import Image from "next/image";
import {useEffect,useState} from "react";
import {homeAboutPhotoSource} from "@/lib/site-content/home-presentation";


export function HomeAboutPhoto({caption}:{caption:string}){
 const [published,setPublished]=useState(false);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-about-photos",{signal:controller.signal,cache:"no-store"})
   .then(response=>response.ok?response.json():null)
   .then((slots:unknown)=>{if(slots&&typeof slots==="object"&&"office" in slots)setPublished(slots.office===true);})
   .catch(()=>{});
  return ()=>controller.abort();
 },[]);
 return <>
  <Image src={homeAboutPhotoSource(published,failed)}
   alt="" fill sizes="(max-width: 720px) 100vw, 50vw"
   unoptimized={published&&!failed} onError={()=>setFailed(true)}/>
  <span>{caption}</span>
 </>;
}
