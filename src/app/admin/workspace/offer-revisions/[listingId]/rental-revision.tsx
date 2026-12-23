"use client";
/* eslint @next/next/no-img-element: off -- Private previews use the authenticated same-origin endpoint. */
import Link from "next/link";
import {useState} from "react";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {offerRevisionAction} from "./actions";
import styles from "./rental-revision.module.css";

type Values={mode:string|null;amount:string|null;currency:string|null;unit:string|null;vat:string|null;status:string|null};
type Revision={kind:"rental"|"sale";code:string;machine_id:string;current_version:number;base_version:number;version:number;payload:Values;live:Values};
const statusLabels:Record<string,string>={unknown:"Не е определено",available:"Наличен",reserved:"Резервиран",rented:"Отдаден под наем",unavailable:"Неналичен"};
const modeLabels:Record<string,string>={fixed:"Фиксирана цена",from:"Цена от",on_request:"По запитване"};
export function RentalRevision({revision:r,listingId,owner,saved,error,model,preview,presets}:{
 revision:Revision;presets:Values[];listingId:string;owner:boolean;saved:boolean;error:boolean;model:string|null;preview:{id:string;provisional:boolean}|null
}) {
 const {t}=useAdminLocale();
 const [photoFailed,setPhotoFailed]=useState(false);
 const showPhoto=!!preview&&!photoFailed;
 const units=["час","ден","седмица","месец"];
 const initialUnit=r.payload.unit??"";
 const [unitChoice,setUnitChoice]=useState(units.includes(initialUnit)||!initialUnit?initialUnit:"__custom");
 const [customUnit,setCustomUnit]=useState(units.includes(initialUnit)?"":initialUnit);
 const seenRates=new Set<string>();
 const availableRates=[...presets,r.payload,r.live].filter(p=>{
   if(p.amount==null||p.amount.trim()===""||!Number.isFinite(Number(p.amount)))return false;
   const key=JSON.stringify([Number(p.amount),p.currency,p.unit,p.mode,p.vat]);
   if(seenRates.has(key))return false;
   seenRates.add(key);
   return true;
 });
 function applyRate(form:HTMLFormElement|null,rate:Values){
   if(!form)return;
   for(const [name,value] of [
     ["amount",rate.amount],["currency",rate.currency],
     ["mode",rate.mode],["vat",rate.vat]
   ] as const){
     const field=form.elements.namedItem(name);
     if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement){
       field.value=value??"";
     }
   }
   const unit=rate.unit??"";
   setUnitChoice(!unit||units.includes(unit)?unit:"__custom");
   setCustomUnit(units.includes(unit)?"":unit);
 }
 const hidden=(action:string)=><><input type="hidden" name="id" value={listingId}/><input type="hidden" name="version" value={r.version}/><input type="hidden" name="action" value={action}/></>;
 const stale=r.base_version!==r.current_version;
 const status=(v:string|null)=>t(statusLabels[v??"unknown"]??v??"Не е определено");
 const mode=(v:string|null)=>t(modeLabels[v??""]??"Не е посочено");
 const livePrice=r.live.amount!==null ? [r.live.amount,r.live.currency,r.live.unit].filter(Boolean).join(" · ") : mode(r.live.mode);
 return <div className={styles.workspace}>
   <nav className={styles.breadcrumb} aria-label={t("Навигация")}>
     <Link href="/admin">{t("Администрация")}</Link><span aria-hidden="true">/</span>
     <Link href="/admin/workspace/rentals">{t("Под наем")}</Link><span aria-hidden="true">/</span><span>{t("Редакция на оферта")}</span>
   </nav>
   <header className={styles.header}>
     <div>
       <Link className={styles.machinePreview} href={"/admin/workspace/machines/"+r.machine_id} aria-label={t("Отвори досието")}>
         {showPhoto&&preview
           ? <img src={"/api/admin/media/"+preview.id+"/preview?machineId="+r.machine_id+"&variant=thumbnail"} alt={t("Снимка на машината")} onError={()=>setPhotoFailed(true)}/>
           : <img className={styles.logo} src="/images/brand/logo-master.svg" alt="STAIGER BG"/>}
       </Link>
       {showPhoto&&preview?.provisional&&<p className={styles.previewNote}>{t("Временен преглед")}</p>}
       <p className={styles.eyebrow}>{t("Оферта за наем")}</p><h1>{r.code}</h1>
       {model&&<p className={styles.model}>{model}</p>}
       <p>{t("Редактирайте тарифата и записаната наличност. Промените се запазват като чернова.")}</p></div>
     <div className={styles.links}>
       <Link href="/admin/workspace/rentals">{t("Назад към офертите")}</Link>
       <Link href={"/admin/workspace/machines/"+r.machine_id}>{t("Отвори досието")}</Link>
     </div>
   </header>
   {error&&<p className={styles.alert} role="alert">{t("Промяната не беше записана. Обновете страницата и проверете данните.")}</p>}
   {saved&&<p className={styles.success} role="status">{t("Действието е изпълнено.")}</p>}
   {stale&&<p className={styles.alert} role="alert">{t("Публикуваното досие е променено. Откажете черновата и започнете отново.")}</p>}
   <div className={styles.columns}>
     <form action={offerRevisionAction} className={styles.editor}>
       {hidden("save")}<input type="hidden" name="base" value={r.base_version}/>
       <section className={styles.card}>
         <h2>{t("Тарифа")}</h2><p>{t("Въведете договорената цена и периода, за който важи.")}</p>
         <label className={styles.field}>
           {t("Избери съществуваща тарифа")}
           <select disabled={availableRates.length===0} defaultValue="" onChange={e=>{
             const index=e.target.value;
             if(index!==""){
               const rate=availableRates[Number(index)];
               if(rate)applyRate(e.currentTarget.form,rate);
             }
             e.target.value="";
           }}>
             <option value="">{t("Избери тарифа или въведи ръчно")}</option>
             {availableRates.map((rate,index)=><option key={index} value={index}>
               {[Number(rate.amount).toLocaleString("bg-BG",{maximumFractionDigits:2}),
                 rate.currency,rate.unit,modeLabels[rate.mode??""]??rate.mode,
                 rate.vat==="true"?t("ДДС включен"):rate.vat==="false"?t("Без ДДС"):null
               ].filter(Boolean).join(" · ")}
             </option>)}
           </select>
           <small>{t("След избора можеш да редактираш всички полета ръчно.")}</small>
         </label>

         <label className={styles.field}>{t("Начин на ценообразуване")}
           <select name="mode" defaultValue={r.payload.mode??""}>
             <option value="">{t("Не е посочен")}</option>
             {Object.entries(modeLabels).map(([v,label])=><option key={v} value={v}>{t(label)}</option>)}
           </select>
         </label>
         <label className={styles.field}>{t("Бърз избор на цена")}
  <select name="quickAmount" defaultValue="" onChange={e=>{
    const amount=e.currentTarget.form?.elements.namedItem("amount");
    if(amount instanceof HTMLInputElement && e.currentTarget.value!==""){
      amount.value=e.currentTarget.value;
    }
    e.currentTarget.value="";
  }}>
    <option value="">{t("Избери стойност или въведи ръчно")}</option>
    {Array.from({length:50},(_,i)=>(i+1)*10).map(value=>
      <option key={value} value={value}>{value}</option>
    )}
  </select>
</label>
         <div className={styles.rateGrid}>
           <label className={styles.field}>{t("Цена")}
             <input name="amount" type="number" min="0" max="999999999999.99" step="0.01" defaultValue={r.payload.amount??""} placeholder="0.00"/>
           </label>
           <label className={styles.field}>{t("Валута")}
             <input name="currency" maxLength={3} pattern="[A-Za-z]{3}" list="rental-currencies" defaultValue={r.payload.currency??""} placeholder="EUR"/>
           </label>
           <datalist id="rental-currencies"><option value="EUR"/><option value="BGN"/></datalist>
           <label className={styles.field}>{t("Период / единица")}
             <select name={unitChoice==="__custom"?undefined:"unit"} value={unitChoice} onChange={e=>setUnitChoice(e.target.value)}>
               <option value="">{t("Не е посочено")}</option>
               {units.map(v=><option key={v} value={v}>{t(v)}</option>)}
               <option value="__custom">{t("Друга единица")}</option>
             </select>
           </label>
         </div>
         {unitChoice==="__custom"&&<label className={styles.field}>{t("Друга единица")}
           <input name="unit" maxLength={80} required value={customUnit} onChange={e=>setCustomUnit(e.target.value)}/>
         </label>}
         <label className={styles.field}>{t("ДДС")}
           <select name="vat" defaultValue={r.payload.vat??""}>
             <option value="">{t("Не е посочено")}</option><option value="true">{t("Включен")}</option><option value="false">{t("Не е включен")}</option>
           </select>
         </label>
       </section>
       <section className={styles.card}>
         <h2>{t("Записана наличност")}</h2>
         <label className={styles.field}>{t("Наличност")}
           <select name="status" defaultValue={r.payload.status??"unknown"}>
             {Object.entries(statusLabels).map(([v,label])=><option key={v} value={v}>{t(label)}</option>)}
           </select>
         </label>
         <p>{t("За конкретни дати проверете календара. Този статус не създава резервация.")}</p>
         <Link className={styles.textLink} href="/admin/workspace/availability">{t("Наличност и календар")} →</Link>
       </section>
       <div className={styles.saveBar}>
         <button className={styles.primary} type="submit">{t("Запази чернова")}</button>
         <Link href="/admin/workspace/rentals">{t("Назад към офертите")}</Link>
       </div>
     </form>
     <aside className={styles.sidebar}>
       <section className={styles.card}>
         <h2>{t("Публикувани стойности")}</h2>
         <dl><dt>{t("Тарифа")}</dt><dd>{livePrice}</dd>
           <dt>{t("Начин на ценообразуване")}</dt><dd>{mode(r.live.mode)}</dd>
           <dt>{t("ДДС")}</dt><dd>{t(r.live.vat==="true"?"Включен":r.live.vat==="false"?"Не е включен":"Не е посочено")}</dd>
           <dt>{t("Наличност")}</dt><dd>{status(r.live.status)}</dd>
         </dl>
       </section>
       <section className={styles.card}>
         <h2>{t("Договорени условия")}</h2>
         <p>{t("Специалните условия се договарят за конкретния клиент в клиентската оферта.")}</p>
         <Link className={styles.textLink} href={"/admin/workspace/client-quotes/new?listing="+listingId}>{t("Нова клиентска оферта")} →</Link>
       </section>
       {r.version>0&&<section className={styles.card}>
         <h2>{t("Действия с черновата")}</h2>
         {owner&&<form action={offerRevisionAction}>{hidden("publish")}<button className={styles.primary} disabled={stale}>{t("Публикувай")}</button></form>}
         <form action={offerRevisionAction}>{hidden("discard")}<button className={styles.secondary}>{t("Откажи черновата")}</button></form>
       </section>}
     </aside>
   </div>
 </div>;
}
