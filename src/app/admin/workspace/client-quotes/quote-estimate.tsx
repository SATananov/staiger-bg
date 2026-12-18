"use client";
import {useEffect,useRef,useState} from "react";
import type {Locale} from "@/config/locales";
import {getQuoteLabels} from "@/lib/admin/quote-labels";

const documentLocale={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const;
export function QuoteEstimate({locale}:{locale:Locale}){
 const ref=useRef<HTMLParagraphElement>(null);
 const [estimate,setEstimate]=useState<{net:number;total:number|null;currency:string}|null>(null);
 useEffect(()=>{
  const form=ref.current?.closest("form");if(!form)return;
  const update=()=>{
   const data=new FormData(form);
   const raw=(key:string)=>String(data.get(key)??"").trim();
   const num=(key:string)=>raw(key)===""?NaN:Number(raw(key));
   const qty=num("quantity"),rate=num("rate"),transport=num("transport"),vat=num("vat"),currency=raw("currency").toUpperCase();
   if(![qty,rate,transport].every(n=>Number.isFinite(n)&&n>=0)||qty<=0||!/^[A-Z]{3}$/.test(currency)){setEstimate(null);return;}
   const net=qty*rate+transport;
   setEstimate({net,total:raw("vat")!==""&&Number.isFinite(vat)&&vat>=0?net+vat:null,currency});
  };
  update();form.addEventListener("input",update);form.addEventListener("change",update);
  return ()=>{form.removeEventListener("input",update);form.removeEventListener("change",update);};
 },[]);
 const l=getQuoteLabels(documentLocale[locale]);
 const fmt=(n:number)=>n.toLocaleString(documentLocale[locale],{minimumFractionDigits:2,maximumFractionDigits:2})+" "+estimate?.currency;
 return <p ref={ref} aria-live="polite">{estimate&&<>{l.net}: {fmt(estimate.net)}{estimate.total!==null&&<> · {l.total}: {fmt(estimate.total)}</>}</>}</p>;
}
