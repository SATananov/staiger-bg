"use client";
import {useEffect,useRef,useState} from "react";
import type {Locale} from "@/config/locales";
import {estimateQuoteTax,rentalBillableUnits} from "@/lib/admin/quote-tax";
import {getQuoteLabels} from "@/lib/admin/quote-labels";
import {rentalText} from "@/lib/admin/rental-labels";
import styles from "./quote-compact.module.css";
import {operatorLabels} from "@/lib/admin/operator-labels";

const languageFor={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const;
const labels={
 bg:{title:"Текуща сметка",rent:"Наем",pending:"Попълнете цена, количество и ДДС за крайна сума.",preview:"Ориентировъчно до запазване."},
 en:{title:"Live estimate",rent:"Rental",pending:"Enter price, quantity and VAT treatment for a total.",preview:"Estimate until saved."},
 el:{title:"Τρέχων υπολογισμός",rent:"Μίσθωση",pending:"Συμπληρώστε τιμή, ποσότητα και ΦΠΑ.",preview:"Εκτίμηση έως την αποθήκευση."},
 sr:{title:"Trenutni obračun",rent:"Zakup",pending:"Unesite cenu, količinu i PDV režim.",preview:"Procena do čuvanja."}
} as const;
type Values={quantity:string;rate:string;transport:string;currency:string;mode:string;custom:string;period:string;operator:string;operatorRate:string;operatorQuantity:string};

export function QuoteLiveSummary({locale,rental}:{locale:Locale;rental:boolean}){
 const ref=useRef<HTMLDetailsElement>(null);
 const [values,setValues]=useState<Values|null>(null);
 useEffect(()=>{
  const details=ref.current,form=details?.closest("form");
  if(!details||!form)return;
  if(window.matchMedia("(max-width: 1050px)").matches)details.open=false;
  let active=true;
  const update=()=>{
   if(!active)return;
   const data=new FormData(form);
   const get=(k:string)=>String(data.get(k)??"").trim().replace(",",".");
   const period=get("period");
   const billed=rental&&(period==="hour"||period==="day")
    ?rentalBillableUnits(period,get("start"),get("end")):null;
   const quantity=rental&&(period==="hour"||period==="day")?(billed===null?"":String(billed)):get("quantity");
   setValues({quantity,rate:get("rate"),transport:get("transport"),currency:get("currency"),mode:get("tax_mode"),custom:get("tax_rate"),period,operator:get("operator"),operatorRate:get("operator_rate"),operatorQuantity:get("operator_quantity")});
  };
  const changed=()=>queueMicrotask(update);
  update();form.addEventListener("input",changed);form.addEventListener("change",changed);
  return ()=>{active=false;form.removeEventListener("input",changed);form.removeEventListener("change",changed);};
 },[rental]);
 const w=labels[locale],l=getQuoteLabels(languageFor[locale]),r=rentalText(languageFor[locale]);
 const operatorCost=values?.operator==="separate"&&values.operatorRate&&values.operatorQuantity ? Math.round(Number(values.operatorRate)*Number(values.operatorQuantity)*100)/100:0;
 const result=values?estimateQuoteTax(values.quantity,values.rate,(Number(values.transport||0)+operatorCost).toFixed(2),values.mode,values.custom):null;
 const base=values?estimateQuoteTax(values.quantity,values.rate,"0",values.mode,values.custom):null;
 const money=(n:string)=>Number(n).toLocaleString(languageFor[locale],{minimumFractionDigits:2,maximumFractionDigits:2})+" "+(values?.currency??"");
 const period=values?.period&&values.period in r?r[values.period as keyof typeof r]:"";
 return <details ref={ref} className={styles.summary} open>
  <summary>{w.title}</summary>
  {values&&result&&base&&values.currency?<>
   <dl aria-live="polite">
    <div><dt>{rental?w.rent:l.quantity} · {values.quantity}{period?" · "+period:""}</dt><dd>{money(base.net)}</dd></div>
    <div><dt>{l.transport}</dt><dd>{money(values.transport)}</dd></div>
    {values.operator==="separate"&&<div><dt>{operatorLabels[locale].price}</dt><dd>{money(String(operatorCost))}</dd></div>}
    <div><dt>{l.net}</dt><dd>{money(result.net)}</dd></div>
    <div><dt>{l.vat}</dt><dd>{result.vat===null?"—":money(result.vat)}</dd></div>
   </dl>
   <div className={styles.total}><span>{l.total}</span><span>{result.total===null?"—":money(result.total)}</span></div>
  </>:<p>{w.pending}</p>}
  <p className={styles.hint}>{w.preview}</p>
 </details>;
}
