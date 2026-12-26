"use client";
import {BulgarianFileInput,ImagePicker,saveThenUse} from "@/app/admin/workspace/pages/image-library/image-picker";
import {useState} from "react";
import Image from "next/image";
import {HERO_SECTIONS,type HeroSection} from "@/services/legacy-catalog/hero-model";
import {heroLocales,validHero,type HeroDocument,type HeroRecord,type HeroText} from "@/lib/site-content/hero-content";
import type {Locale} from "@/config/locales";
import {confirmAction} from "@/lib/admin/confirm-action";
import {HOME_BLOCKS,homeSectionOrder,type HomeBlock} from "@/lib/site-content/home-layout";
import ui from "./visual-editor.module.css";

const names:Record<HeroSection,string>={rentals:"Наеми",sales:"Продажби",service:"Сервиз",transport:"Транспорт",projects:"Проекти"};
const langs:Record<Locale,string>={bg:"Български",en:"English",el:"Ελληνικά",sr:"Srpski"};
const fields:Record<keyof HeroText,string>={kicker:"Кратък надпис",title:"Заглавие",description:"Описание",primary:"Основен бутон",secondary:"Втори бутон"};
export function HeroEditor({initial,defaults,canPublish}:{initial:HeroRecord;defaults:HeroDocument;canPublish:boolean}){
 const [record,setRecord]=useState(initial);
 const [doc,setDoc]=useState<HeroDocument>(initial.draft??initial.published??defaults);
 const [slide,setSlide]=useState<HeroSection>("sales"),[locale,setLocale]=useState<Locale>("bg");
 const [device,setDevice]=useState<"desktop"|"mobile">("desktop");
 const [selected,setSelected]=useState<"hero"|HomeBlock>("hero");
 const [drag,setDrag]=useState<HomeBlock|null>(null);
 const [details,setDetails]=useState<"text"|"image"|"history"|null>("text");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const dirty=JSON.stringify(doc)!==JSON.stringify(record.draft??record.published??defaults);
 const current=doc.slides[slide],copy=current.text[locale];
 function changeText(field:keyof HeroText,value:string){
  setDoc(old=>({...old,slides:{...old.slides,[slide]:{...old.slides[slide],text:{...old.slides[slide].text,
   [locale]:{...old.slides[slide].text[locale],[field]:value}}}}}));
 }
 function imageKey(key:string|null){setDoc(old=>({...old,slides:{...old.slides,[slide]:{...old.slides[slide],imageKey:key}}}));}
 async function upload(file:File){
  const target=slide;
  setBusy(true);setMessage("");
  try{
   const body=new FormData();body.set("file",file);
   const res=await fetch("/api/admin/site-hero",{method:"POST",body});
   const data=await res.json() as {key?:string};
   if(!res.ok||!data.key)throw Error();
   setDoc(old=>({...old,slides:{...old.slides,[target]:{...old.slides[target],imageKey:data.key!}}}));
   setMessage("Снимката е качена. Запазете черновата.");
  }catch{setMessage("Качването не успя. Проверете формата и размера до 8 MB.");}
  finally{setBusy(false);}
 }
 async function action(kind:"save"|"publish"|"restore",version?:number){
  if(kind==="save"&&!validHero(doc)){setMessage("Попълнете всички полета на всеки език.");return;}
  if(kind==="publish"&&!await confirmAction("Да публикуваме ли запазената версия на началния слайдер?"))return;
  if(kind==="restore"&&!await confirmAction("Да заредим ли тази версия като чернова?"))return;
  setBusy(true);setMessage("");
  try{
   const res=await fetch("/api/admin/site-hero",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:kind,version:record.version,content:kind==="save"?doc:undefined,restoreVersion:version})});
   const data=await res.json() as HeroRecord & {error?:string};
   if(!res.ok||!Number.isSafeInteger(data.version))throw Error(data.error);
   setRecord(data);setDoc(data.draft??data.published??defaults);
   setMessage(kind==="save"?"Черновата е запазена.":kind==="publish"?"Версията е публикувана.":"Версията е заредена като чернова.");
  }catch(e){setMessage(e instanceof Error&&e.message==="conflict"?"Има по-нова версия. Презаредете страницата.":"Действието не успя. Проверете достъпа и опитайте отново.");}
  finally{setBusy(false);}
 }
 const src=current.imageKey?"/api/admin/site-hero?key="+encodeURIComponent(current.imageKey):`/images/demo/slides/${slide}.webp`;

 const order=homeSectionOrder(doc);
 const blockNames:Record<HomeBlock,string>={rentals:"Наеми",sales:"Продажби",featured:"Предложения от каталога",services:"Услуги",about:"Защо STAIGER BG"};
 function move(key:HomeBlock,to:number){
  if(busy||to<0||to>=order.length)return;
  const next=order.filter(k=>k!==key);next.splice(to,0,key);
  setDoc(old=>({...old,sectionOrder:next}));
 }
 function selectBlock(key:HomeBlock){
  setSelected(key);
  if(key==="sales"||key==="rentals"){setSlide(key);setDetails("text");}
 }
 function toggle(part:"text"|"image"|"history"){setDetails(old=>old===part?null:part);}
 return <div className={ui.editor}>
  <header className={ui.toolbar}>
   <div><h2>Визуален редактор · Начало</h2><small>Версия {record.version} · {dirty?"Незапазени промени":"Запазено"}</small></div>
   <div className={ui.controls}>
    <button type="button" disabled={busy} onClick={()=>void action("save")}>Запази чернова</button>
    {canPublish&&<button type="button" className={ui.primary} disabled={busy||dirty||!record.draft} onClick={()=>void action("publish")}>Публикувай</button>}
   </div>
  </header>
  {message&&<p role="status" className={ui.message}>{message}</p>}
  <div className={ui.workspace}>
   <section className={ui.canvas}>
    <div className={ui.canvasHead}><h3>Схема на страницата</h3>
     <div className={ui.controls}>
      <button type="button" aria-pressed={device==="desktop"} onClick={()=>setDevice("desktop")}>Компютър</button>
      <button type="button" aria-pressed={device==="mobile"} onClick={()=>setDevice("mobile")}>Телефон</button>
     </div>
    </div>
    <p className={ui.hint}>Изберете блок за преглед. Влачете дръжката за подредба.</p>
    <div className={ui.paper} data-device={device}>
     <div className={ui.nav}>STAIGER <b>BG</b><span>Публична страница</span></div>
     <button type="button" className={ui.hero} aria-pressed={selected==="hero"} onClick={()=>setSelected("hero")}>
      {/* The image is decorative in the schematic. */}
      <Image src={src} width={800} height={420} alt="" unoptimized/>
      <span><small>{copy.kicker}</small><strong>{copy.title}</strong></span>
     </button>
     <div className={ui.finder}>Търсачка · закрепена</div>
     {order.map((key,i)=><div className={ui.block} key={key}
       onDragOver={e=>{if(drag&&!busy)e.preventDefault();}}
       onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}}>
       <button type="button" className={ui.grip} draggable={!busy} aria-label={"Влачи · "+blockNames[key]}
        onDragStart={e=>{setDrag(key);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",key);}}
        onDragEnd={()=>setDrag(null)}>⠿</button>
       <button type="button" className={ui.blockSelect} aria-pressed={selected===key} onClick={()=>selectBlock(key)}>
        <span className={ui.mini} aria-hidden="true"><i/><i/><i/></span>{blockNames[key]}
       </button>
       <div className={ui.arrows}>
        <button type="button" disabled={busy||i===0} aria-label={"Нагоре · "+blockNames[key]} onClick={()=>move(key,i-1)}>↑</button>
        <button type="button" disabled={busy||i===order.length-1} aria-label={"Надолу · "+blockNames[key]} onClick={()=>move(key,i+1)}>↓</button>
       </div>
     </div>)}
    </div>
    <button type="button" disabled={busy} onClick={()=>setDoc(old=>({...old,sectionOrder:[...HOME_BLOCKS]}))}>Върни началния ред</button>
   </section>
   <aside className={ui.inspector}>
    <h3>{selected==="hero"||selected==="sales"||selected==="rentals"?"Слайдер · "+names[slide]:blockNames[selected]}</h3>
    {selected==="hero"||selected==="sales"||selected==="rentals"?<>
     {(selected==="sales"||selected==="rentals")&&<small>Редактирате слайда в горната част на началната страница.</small>}
     <label>Слайд<select value={slide} onChange={e=>{setSlide(e.target.value as HeroSection);setSelected("hero");}}>{HERO_SECTIONS.map(s=><option key={s} value={s}>{names[s]}</option>)}</select></label>
     <div className={ui.tabs}>
      <button type="button" aria-expanded={details==="text"} onClick={()=>toggle("text")}>Текстове</button>
      <button type="button" aria-expanded={details==="image"} onClick={()=>toggle("image")}>Снимка</button><button type="button" aria-expanded={details==="image"} onClick={()=>{setDetails("image");window.dispatchEvent(new Event("open-site-image-library"));}}>От библиотеката</button>
     </div>
     {details==="text"&&<div className={ui.fields}>
      <label>Език<select value={locale} onChange={e=>setLocale(e.target.value as Locale)}>{heroLocales.map(l=><option value={l} key={l}>{langs[l]}</option>)}</select></label>
      {(Object.keys(fields) as (keyof HeroText)[]).map(field=><label key={field}>{fields[field]}
       {field==="description"?<textarea rows={3} maxLength={1200} value={copy[field]} onChange={e=>changeText(field,e.target.value)}/>:
        <input maxLength={160} value={copy[field]} onChange={e=>changeText(field,e.target.value)}/>}</label>)}
     </div>}
     {details==="image"&&<div className={ui.fields}>
      <Image src={src} width={600} height={300} alt="Текуща снимка" unoptimized className={ui.photo}/>
      <ImagePicker onSelect={upload} canDelete={canPublish} currentSrc={src} scope={"home-"+slide} disabled={busy}/>
    <label className={ui.upload}>Избери снимка<BulgarianFileInput accept="image/jpeg,image/png,image/webp" disabled={busy}
       onChange={e=>{const f=e.target.files?.[0];if(f)void saveThenUse(f,upload,"home-"+slide);e.target.value="";}}/></label>
      <small>JPG, PNG или WebP до 8 MB</small>
      <label>Снимка от друг слайд<select value={current.imageKey??""} onChange={e=>imageKey(e.target.value||null)}>
       <option value="">Примерна снимка</option>
       {[...new Set(HERO_SECTIONS.flatMap(s=>doc.slides[s].imageKey?[doc.slides[s].imageKey!]:[]))].map(k=><option key={k} value={k}>{names[HERO_SECTIONS.find(s=>doc.slides[s].imageKey===k)!]}</option>)}
      </select></label>
      {current.imageKey&&<button type="button" onClick={()=>imageKey(null)}>Върни примерната снимка</button>}
     </div>}
    </>:<p>Този блок може да се премества в схемата. Съдържанието му се управлява в съответната секция на сайта.</p>}
    {canPublish&&<div className={ui.history}>
     <button type="button" aria-expanded={details==="history"} onClick={()=>toggle("history")}>История</button>
     {details==="history"&&(!record.history.length?<p>Все още няма публикации.</p>:record.history.map(h=><div key={h.version}>
      <small>Версия {h.version} · {new Date(h.publishedAt).toLocaleString("bg-BG")}</small>
      <button type="button" disabled={busy||dirty} onClick={()=>void action("restore",h.version)}>Възстанови като чернова</button>
     </div>))}
    </div>}
   </aside>
  </div>
  <p className={ui.hint}>Схематичен преглед. Публичният сайт запазва действащата версия до публикуване.</p>
 </div>;
}
