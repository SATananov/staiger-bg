"use client";
/* eslint @next/next/no-img-element: off */
import {useState} from "react";
import styles from "./quote-workspace.module.css";
export function QuotePhoto({src,alt}:{src?:string;alt:string}){
 const [failed,setFailed]=useState<string>();
 return <div className={styles.photo}>{src&&failed!==src
  ?<img src={src} alt={alt} onError={()=>setFailed(src)}/>
  :<img src="/images/brand/logo-master.svg" alt="STAIGER BG"/>}</div>;
}
