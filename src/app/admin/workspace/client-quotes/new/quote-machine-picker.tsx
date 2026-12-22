"use client";
/* eslint @next/next/no-img-element: off -- Protected thumbnails use the same-origin preview endpoint. */
import {useState} from "react";
import type {Locale} from "@/config/locales";
import {quoteUi} from "@/lib/admin/quote-ui";
import type {QuoteListingOption} from "./quote-machine-options";
import styles from "./quote-create.module.css";

export function QuoteMachinePicker({options,selected,locale}:{options:QuoteListingOption[];selected:string;locale:Locale}){
 const [id,setId]=useState(selected);
 const [failed,setFailed]=useState("");
 const t=(s:string)=>quoteUi(locale,s);
 const item=options.find(o=>o.id===id);
 return <>
  <label className={styles.field}>{t("Машина / оферта")}
   <select name="listing_id" required value={id} onChange={e=>{setId(e.target.value);setFailed("");}}>
    <option value="" disabled>{t("Изберете оферта")}</option>
    {options.map(o=><option key={o.id} value={o.id}>{o.code} · {o.kind==="rental"?t("Под наем"):t("Продажба")}</option>)}
   </select>
  </label>
  {item&&<div className={styles.machineCard}>
    <div className={styles.thumb}>
     {item.photoId&&failed!==item.id
      ? <img src={"/api/admin/media/"+item.photoId+"/preview?machineId="+item.machineId+"&variant=thumbnail"} alt="" onError={()=>setFailed(item.id)}/>
      : <img className={styles.logo} src="/images/brand/logo-master.svg" alt="STAIGER BG"/>}
    </div>
    <div><strong>{item.code}</strong><p>{item.model??t("Моделът не е посочен")}</p>
      <span>{item.kind==="rental"?t("Под наем"):t("Продажба")}</span></div>
  </div>}
 </>;
}
