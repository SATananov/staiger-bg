"use client";
import {useState,type ReactNode} from "react";
import Link from "next/link";
import styles from "./sections.module.css";

type Section={id:string;label:string;content:ReactNode;count?:number};
export function PhotoSections({submit,queue,access,queueCount,gallery}:{submit?:ReactNode;queue?:ReactNode;access?:ReactNode;queueCount:number;gallery:boolean}){
 const sections:Section[]=[
  ...(queue?[{id:"queue",label:"Преглед на предложения",content:queue,count:queueCount}]:[]),
  ...(submit?[{id:"submit",label:"Изпрати снимки",content:submit}]:[]),
  ...(access?[{id:"access",label:"Достъп",content:access}]:[])
 ];
 const [active,setActive]=useState(sections[0]?.id??"");
 return <div className={styles.root}>
 <div className={styles.toolbar}>
 <nav className={styles.tabs} aria-label="Раздели за снимки">
 {sections.map(s=><button type="button" key={s.id} aria-pressed={active===s.id} onClick={()=>setActive(s.id)}>{s.label}{s.count!==undefined&&<span>{s.count}</span>}</button>)}
 </nav>
 {gallery&&<Link className={styles.gallery} href="/admin/workspace/machine-photos">Галерии на машините</Link>}
 </div>
 {sections.map(s=><div key={s.id} hidden={active!==s.id}>{s.content}</div>)}
 {!sections.length&&<p>Нямате разрешение за подаване или преглед.</p>}
 </div>;
}
