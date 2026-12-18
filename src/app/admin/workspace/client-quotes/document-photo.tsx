"use client";
import {useState} from "react";
import styles from "./quote-document.module.css";

export function DocumentPhoto({src,alt}:{src?:string;alt:string}){
 const [failedSrc,setFailedSrc]=useState<string>();
 const showPhoto=Boolean(src&&src!==failedSrc);
 return <div className={styles.photoFrame}>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  {showPhoto?<img className={styles.machinePhoto} src={src} alt={alt} onError={()=>setFailedSrc(src)}/>
   // eslint-disable-next-line @next/next/no-img-element
   :<img className={styles.fallbackLogo} src="/images/brand/logo-master.svg" alt="STAIGER BG"/>}
 </div>;
}
