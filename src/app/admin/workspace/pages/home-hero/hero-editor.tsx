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
 const [mode,setMode]=useState<"slides"|"layout"|"history">("slides");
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

 return <div className={ui.editor}>
  <header className={ui.toolbar}>
   <div><h2>Редактиране на съдържанието</h2>{dirty&&<small>Незапазени промени</small>}</div>
   <div className={ui.controls}>
    <button type="button" disabled={busy||!dirty}
     onClick={()=>void action("save")}>Запази</button>
    {canPublish&&<button type="button" className={ui.primary}
     disabled={busy||dirty||!record.draft}
     onClick={()=>void action("publish")}>Публикувай</button>}
   </div>
  </header>

  <nav className={ui.controls} aria-label="Начална страница">
   <button type="button" aria-pressed={mode==="slides"}
    onClick={()=>setMode("slides")}>Слайдер</button>
   <button type="button" aria-pressed={mode==="layout"}
    onClick={()=>setMode("layout")}>Подредба</button>
   {canPublish&&<button type="button" aria-pressed={mode==="history"}
    onClick={()=>setMode("history")}>История</button>}
  </nav>

  {message&&<p role="status" className={ui.message}>{message}</p>}

  {mode==="slides"&&<div className={ui.workspace}>
   <section className={ui.canvas}>
    <h3>Слайдове</h3>

    {HERO_SECTIONS.map(s=>{
     const image=doc.slides[s].imageKey
      ?"/api/admin/site-hero?key="+encodeURIComponent(doc.slides[s].imageKey!)
      :"/images/demo/slides/"+s+".webp";

     return <button type="button" key={s}
      className={ui.slideCard} aria-pressed={slide===s}
      disabled={busy}
      onClick={()=>{setSlide(s);setDetails("text");}}>
      <Image src={image} alt="" width={96} height={60} unoptimized/>
      <span>{names[s]}</span>
     </button>;
    })}
   </section>

   <section className={ui.inspector}>
    <h3>{names[slide]}</h3>

    <div className={ui.tabs}>
     <button type="button" aria-pressed={details==="text"}
      onClick={()=>setDetails("text")}>Текст</button>
     <button type="button" aria-pressed={details==="image"}
      onClick={()=>setDetails("image")}>Снимка</button>
     <button type="button"
      onClick={()=>{setDetails("image");window.dispatchEvent(new Event("open-site-image-library"));}}>
      От библиотеката
     </button>
    </div>

    <div className={ui.previewCard}>
     <div className={ui.controls}>
      <button type="button" aria-pressed={device==="desktop"}
       onClick={()=>setDevice("desktop")}>Компютър</button>
      <button type="button" aria-pressed={device==="mobile"}
       onClick={()=>setDevice("mobile")}>Телефон</button>
     </div>
     <div className={ui.previewImage} data-device={device}>
      <Image src={src} alt="Преглед на слайда" width={800} height={420} unoptimized/>
      <span><small>{copy.kicker}</small><strong>{copy.title}</strong></span>
     </div>
    </div>

    {details==="text"&&<div className={ui.fields}>
     <label>Език
      <select value={locale} onChange={e=>setLocale(e.target.value as Locale)}>
       {heroLocales.map(l=><option key={l} value={l}>{langs[l]}</option>)}
      </select>
     </label>

     {(Object.keys(fields) as (keyof HeroText)[]).map(field=>
      <label key={field} className={field==="primary"||field==="secondary"?ui.buttonField:undefined}>{fields[field]}
       {field==="description"
        ?<textarea rows={3} maxLength={1200} value={copy[field]}
          onChange={e=>changeText(field,e.target.value)}/>
        :<input maxLength={160} value={copy[field]}
          onChange={e=>changeText(field,e.target.value)}/>}
      </label>
     )}
    </div>}

    {details==="image"&&<div className={ui.fields}>
     <label className={ui.upload}>
      Избери снимка
      <BulgarianFileInput accept="image/jpeg,image/png,image/webp" disabled={busy}
       onChange={e=>{
        const f=e.target.files?.[0];
        if(f)void saveThenUse(f,upload,"home-"+slide);
        e.target.value="";
       }}/>
     </label>
     <small>JPG, PNG или WebP до 8 MB</small>
     <ImagePicker onSelect={upload} canDelete={canPublish}
      currentSrc={src} scope={"home-"+slide} disabled={busy}/>
     <label>Снимка от друг слайд
      <select value={current.imageKey??""}
       onChange={e=>imageKey(e.target.value||null)}>
       <option value="">Примерна снимка</option>
       {[...new Set(HERO_SECTIONS.flatMap(s=>doc.slides[s].imageKey?[doc.slides[s].imageKey!]:[]))]
        .map(k=><option key={k} value={k}>
         {names[HERO_SECTIONS.find(s=>doc.slides[s].imageKey===k)!]}
        </option>)}
      </select>
     </label>
     {current.imageKey&&<button type="button"
      onClick={()=>imageKey(null)}>Върни примерната снимка</button>}
    </div>}
   </section>
  </div>}

  {mode==="layout"&&<section className={ui.orderPanel}>
   <h3>Подредба на страницата</h3>
   <div className={ui.fixedOrder}><span>Слайдер и търсачка</span><small>Закрепени</small></div>
   {order.map((key,i)=><div className={ui.block} key={key}
    onDragOver={e=>{if(drag&&!busy)e.preventDefault();}}
    onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}}>
    <button type="button" className={ui.grip} draggable={!busy}
     aria-label={"Влачи · "+blockNames[key]}
     onDragStart={e=>{
      setDrag(key);
      e.dataTransfer.effectAllowed="move";
      e.dataTransfer.setData("text/plain",key);
     }}
     onDragEnd={()=>setDrag(null)}>⠿</button>
    <strong className={ui.blockName}>{i+1}. {blockNames[key]}</strong>
    <div className={ui.arrows}>
     <button type="button" disabled={busy||i===0}
      aria-label={"Нагоре · "+blockNames[key]} onClick={()=>move(key,i-1)}>↑</button>
     <button type="button" disabled={busy||i===order.length-1}
      aria-label={"Надолу · "+blockNames[key]} onClick={()=>move(key,i+1)}>↓</button>
    </div>
   </div>)}
   <button type="button" disabled={busy}
    onClick={async()=>{if(await confirmAction("Да върнем ли началния ред?"))setDoc(old=>({...old,sectionOrder:[...HOME_BLOCKS]}));}}>
    Възстанови началния ред
   </button>
  </section>}

  {mode==="history"&&canPublish&&<section className={ui.historyPanel}>
   <h3>История на публикациите</h3>

   {!record.history.length?<p>Все още няма публикации.</p>:
    record.history.map(h=><div className={ui.historyRow} key={h.version}>
     <div className={ui.historyDate}>
      <strong>{new Date(h.publishedAt).toLocaleDateString("bg-BG")}</strong>
      <span>{new Date(h.publishedAt).toLocaleTimeString("bg-BG",{hour:"2-digit",minute:"2-digit"})}</span>
     </div>

     {h.version===record.publishedVersion&&
      <span className={ui.liveBadge}>Текуща публикация</span>}

     <button type="button" disabled={busy||dirty}
      onClick={()=>void action("restore",h.version)}>
      Възстанови като чернова
     </button>
    </div>)}
  </section>}
 </div>;
}