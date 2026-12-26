"use client";
import {BulgarianFileInput,ImagePicker,saveThenUse} from "@/app/admin/workspace/pages/image-library/image-picker";
import {useState} from "react";
import Image from "next/image";
import {pageLocales,type PageContent,type PageLocale} from "@/lib/site-content/model";
import type {ShowcaseSlot} from "@/lib/site-content/showcase";
import type {PhotoState} from "../showcase/showcase-manager";
import {sitePageAction} from "../actions";
import ui from "./transport-editor.module.css";

const langs:Record<PageLocale,string>={bg:"Български",en:"English",el:"Ελληνικά",sr:"Srpski"};
export function TransportEditor({initial,version,photos,canPublish,hasDraft}:{initial:PageContent;version:number;photos:Record<ShowcaseSlot,PhotoState>;canPublish:boolean;hasDraft:boolean}){
 const [content,setContent]=useState(initial),[locale,setLocale]=useState<PageLocale>("bg");
 const [selected,setSelected]=useState(-1),[tab,setTab]=useState<"text"|"image">("text");
 const [states,setStates]=useState(photos),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const dirty=JSON.stringify(content)!==JSON.stringify(initial);
 const slot=(selected<0?"transport-hero":"transport-"+selected) as ShowcaseSlot;
 const state=states[slot];
 const heading=selected<0?content[locale].title:content[locale].sections[selected]?.heading??"";
 const body=selected<0?content[locale].lead:content[locale].sections[selected]?.body??"";
 function previewSource(i:number){
  const key=(i<0?"transport-hero":"transport-"+i) as ShowcaseSlot;
  const photo=states[key];
  return photo&&(photo.draft||photo.published)?
   "/api/admin/site-showcase-photo?slot="+key+"&variant="+(photo.draft?"draft":"published")+"&v="+photo.version:
   i<0?"/images/transport-editorial/transport-white-lowloader.webp":null;
 }
 const src=previewSource(selected);
 function edit(field:"heading"|"body",value:string){
  setContent(old=>{
   const page=old[locale];
   if(selected<0)return {...old,[locale]:{...page,[field==="heading"?"title":"lead"]:value}};
   return {...old,[locale]:{...page,sections:page.sections.map((s,i)=>i===selected?{...s,[field]:value}:s)}};
  });
 }
 async function upload(file:File){
  if(!state)return;
  setBusy(true);setMessage("");
  try{
   const form=new FormData();form.set("file",file);form.set("slot",slot);form.set("version",String(state.version));
   const response=await fetch("/api/admin/site-showcase-photo",{method:"POST",body:form});
   if(!response.ok)throw Error();
   const data=await response.json() as PhotoState;
   setStates(old=>({...old,[slot]:data}));setMessage("Снимката е запазена като чернова.");
  }catch{setMessage("Качването не успя. Проверете формата, размера до 8 MB и презаредете при конфликт.");}
  finally{setBusy(false);}
 }
 async function publishPhoto(){
  if(!state||!window.confirm("Да публикуваме ли черновата на тази снимка?"))return;
  setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/admin/site-showcase-photo",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({slot,action:"publish",version:state.version})});
   if(!response.ok)throw Error();
   const data=await response.json() as PhotoState;
   setStates(old=>({...old,[slot]:data}));setMessage("Снимката е публикувана.");
  }catch{setMessage("Публикуването не успя. Обновете страницата.");}
  finally{setBusy(false);}
 }
 return <div className={ui.editor}>
  <header className={ui.bar}><div><h2>Визуален редактор · Транспорт</h2><small>Текстове v{version} · Снимките се публикуват отделно</small></div>
   <div><button form="transport-text" type="submit">Запази текстовете</button>
    {canPublish&&<form action={sitePageAction}>
     <input type="hidden" name="action" value="publish"/><input type="hidden" name="slug" value="transport"/>
     <input type="hidden" name="version" value={version}/><button disabled={!hasDraft||dirty}>Публикувай текстовете</button>
    </form>}</div>
  </header>
  {message&&<p role="status">{message}</p>}
  <div className={ui.workspace}>
   <section className={ui.canvas}><h3>Схема на страницата</h3>
    {[-1,...content.bg.sections.map((_,i)=>i)].map(i=>{
     const title=i<0?"Начална снимка":content[locale].sections[i]?.heading;
     const key=(i<0?"transport-hero":"transport-"+i) as ShowcaseSlot;
     const photo=states[key];
     const image=photo&&(photo.draft||photo.published)?"/api/admin/site-showcase-photo?slot="+key+"&variant="+(photo.draft?"draft":"published")+"&v="+photo.version:null;
     return <button type="button" className={ui.card} key={i} aria-pressed={selected===i}
      onClick={()=>{setSelected(i);setMessage("");}}>
      {image||previewSource(i)?<Image src={image??previewSource(i)!} alt="" width={180} height={110} unoptimized/>:<span className={ui.placeholder}>Снимка</span>}<span>{title}</span>
     </button>;
    })}
    <small>Останалите части на страницата запазват сегашното си оформление.</small>
   </section>
   <section className={ui.inspector}>
    <h3>{selected<0?"Начална секция":heading}</h3>
    <div className={ui.tabs}><button type="button" aria-pressed={tab==="text"} onClick={()=>setTab("text")}>Текст</button>
     <button type="button" aria-pressed={tab==="image"} onClick={()=>setTab("image")}>Снимка</button><button type="button" aria-pressed={tab==="image"} onClick={()=>{setTab("image");window.dispatchEvent(new Event("open-site-image-library"));}}>От библиотеката</button></div>
    <div className={ui.preview}>{src?<Image src={src} width={600} height={300} alt="Преглед на избраната снимка" unoptimized/>:<small>Няма качена снимка за този блок.</small>}
     {selected<0&&!(state?.draft||state?.published)&&<small>Илюстративно изображение</small>}
     <strong>{heading}</strong><p>{body}</p></div>
    {tab==="image"&&!!state&&<ImagePicker onSelect={upload} canDelete={canPublish} currentSrc={src} scope={slot} disabled={busy}/>}
    {tab==="text"?<div className={ui.fields}>
     <label>Език<select value={locale} onChange={e=>setLocale(e.target.value as PageLocale)}>{pageLocales.map(l=><option key={l} value={l}>{langs[l]}</option>)}</select></label>
     <label>Заглавие<input value={heading} maxLength={160} onChange={e=>edit("heading",e.target.value)}/></label>
     <label>Описание<textarea value={body} rows={5} maxLength={selected<0?1200:3000} onChange={e=>edit("body",e.target.value)}/></label>
    </div>:<div className={ui.fields}>
     <div className={ui.fileControl}>
      <strong>Качи снимка за чернова</strong>
      <div className={ui.fileRow}>
       <label className={ui.fileButton}>
        <BulgarianFileInput accept="image/jpeg,image/png,image/webp" disabled={busy||!state}
         onChange={e=>{const f=e.target.files?.[0];if(f)void saveThenUse(f,upload,slot);e.target.value="";}}/>
        <span>Избери снимка</span>
       </label>
       <small role="status">{busy?"Обработва се…":state?.draft?"Има снимка в черновата":"Няма избрана нова снимка"}</small>
      </div>
     </div>
     <small>JPG, PNG или WebP до 8 MB</small>
     {canPublish&&<button type="button" disabled={busy||!state?.draft} onClick={()=>void publishPhoto()}>Публикувай снимката</button>}
    </div>}
   </section>
  </div>
  <form id="transport-text" action={sitePageAction}>
   <input type="hidden" name="action" value="save"/><input type="hidden" name="slug" value="transport"/>
   <input type="hidden" name="version" value={version}/><input type="hidden" name="sectionCount" value="3"/>
   {pageLocales.map(l=><div key={l}>
    <input type="hidden" name={l+".title"} value={content[l].title}/>
    <input type="hidden" name={l+".lead"} value={content[l].lead}/>
    {content[l].sections.map((s,i)=><div key={i}>
     <input type="hidden" name={l+"."+i+".heading"} value={s.heading}/>
     <input type="hidden" name={l+"."+i+".body"} value={s.body}/>
    </div>)}
   </div>)}
  </form>
 </div>;
}
