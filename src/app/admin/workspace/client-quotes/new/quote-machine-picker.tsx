"use client";
/* eslint @next/next/no-img-element: off -- Protected thumbnails use the same-origin preview endpoint. */
import {useState,type CSSProperties} from "react";
import type {Locale} from "@/config/locales";
import {quoteUi} from "@/lib/admin/quote-ui";
import type {QuoteListingOption} from "./quote-machine-options";
import styles from "./quote-create.module.css";

type Filter="all"|"rental"|"sale"|"mixed";

export function QuoteMachinePicker({
 options,selected,locale,mixedMachineIds,canCreate
}:{
 options:QuoteListingOption[];
 selected:string;
 locale:Locale;
 mixedMachineIds:string[];
 canCreate:boolean;
}){
 const [id,setId]=useState(selected);
 const [failed,setFailed]=useState("");
 const [filter,setFilter]=useState<Filter>("all");
 const t=(s:string)=>quoteUi(locale,s);

 const item=options.find(o=>o.id===id);
 const mixed=new Set(mixedMachineIds);

 const filtered=options.filter(o=>
   filter==="all"||
   (filter==="mixed"?mixed.has(o.machineId):o.kind===filter)
 );

 const machines=[...new Map(filtered.map(o=>[o.machineId,o])).values()];
 const alternatives=item?options.filter(o=>o.machineId===item.machineId):[];

 const colors={
  all:{bg:"#edf2f7",fg:"#173b5b",active:"#123b62"},
  rental:{bg:"#e0edff",fg:"#214f89",active:"#214f89"},
  sale:{bg:"#fce0e3",fg:"#93202c",active:"#93202c"},
  mixed:{bg:"#eee3ff",fg:"#6332a1",active:"#6332a1"}
 };

 function changeFilter(v:Filter){
   setFilter(v);
   if(item&&(v==="rental"||v==="sale")&&item.kind!==v)setId("");
   if(item&&v==="mixed"&&!mixed.has(item.machineId))setId("");
 }

 function buttonStyle(bg:string,fg:string,active=false):CSSProperties{
   return {
     background:bg,color:fg,border:active?"2px solid currentColor":"1px solid #c6d3df",
     borderRadius:9,padding:"10px 16px",fontWeight:700,
     minHeight:42,cursor:"pointer"
   };
 }

 const actionColor=item?.kind==="sale"?"#93202c":"#214f89";

 return <>
   <div role="group" aria-label={t("Вид оферта")}
     style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:14}}>
     {([
       ["all","Всички"],
       ["rental","R · Под наем"],
       ["sale","S · Продажба"],
       ["mixed","R&S · Наем и продажба"]
     ] as const).map(([v,label])=>
       <button key={v} type="button" aria-pressed={filter===v}
         style={buttonStyle(
           filter===v?colors[v].active:colors[v].bg,
           filter===v?"#fff":colors[v].fg
         )}
         onClick={()=>changeFilter(v)}>{t(label)}</button>
     )}
   </div>

   <input type="hidden" name="listing_id" value={id}/>

   <label className={styles.field}>{t("Машина / оферта")}
    <select required value={filter==="mixed"?(item?.machineId??""):id}
      onChange={e=>{
        const next=filter==="mixed"
          ?filtered.find(o=>o.machineId===e.target.value)?.id??""
          :e.target.value;
        setId(next);setFailed("");
      }}>
     <option value="">{t("Изберете оферта")}</option>
     {filter==="mixed"
       ?machines.map(o=><option key={o.machineId} value={o.machineId}>
          {o.model??t("Моделът не е посочен")} · R&S
        </option>)
       :filtered.map(o=><option key={o.id} value={o.id}>
          {o.code} · {o.kind==="rental"?t("Под наем"):t("Продажба")}
        </option>)}
    </select>
   </label>

   {!filtered.length&&<p role="status">{t("Няма намерени оферти за този филтър.")}</p>}

   {item&&<div className={styles.machineCard}
     style={{borderLeft:"5px solid "+actionColor,
       background:item.kind==="sale"?"#fff1f2":"#eff6ff"}}>
     <div className={styles.thumb}>
       <img className={styles.logo} src="/images/brand/logo-master.svg" alt="STAIGER BG"
         style={{display:item.photoId&&failed!==item.id?"none":undefined}}/>
       {item.photoId&&failed!==item.id&&
         <img src={"/api/admin/media/"+item.photoId+"/preview?machineId="+item.machineId+"&variant=thumbnail"}
           alt="" onError={()=>setFailed(item.id)}/>}
     </div>
     <div><strong>{item.code}</strong>
       <p>{item.model??t("Моделът не е посочен")}</p>
       <span>{item.kind==="rental"?t("Под наем"):t("Продажба")}</span>
     </div>
   </div>}

   {filter==="mixed"&&item&&<div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:12}}>
     {alternatives.map(o=><button type="button" key={o.id}
       aria-pressed={id===o.id}
       style={buttonStyle(
         o.kind==="rental"?"#e0edff":"#fce0e3",
         o.kind==="rental"?"#214f89":"#93202c",
         id===o.id
       )}
       onClick={()=>setId(o.id)}>
       {o.kind==="rental"?t("Оферта за наем"):t("Оферта за продажба")} · {o.code}
     </button>)}
   </div>}

   <div style={{marginTop:14,display:"grid",gap:6}}>
    <button type="submit" disabled={!item||!canCreate}
      style={{
        ...buttonStyle(item? actionColor:"#e5eaf0",item?"#fff":"#526779"),
        cursor:item&&canCreate?"pointer":"not-allowed",
        opacity:canCreate?1:.6
      }}>
      {item?.kind==="sale"||(!item&&filter==="sale")
        ?t("Създай оферта за продажба")
        :t("Създай оферта за наем")}
    </button>
    {!item&&<small>{t("Изберете машина и конкретна оферта.")}</small>}
   </div>
 </>;
}