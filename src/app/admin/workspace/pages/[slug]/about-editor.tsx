"use client";
import {BulgarianFileInput,ImagePicker,saveThenUse} from "@/app/admin/workspace/pages/image-library/image-picker";
import {useState} from "react";
import Image from "next/image";
import {pageLocales,type PageContent,type PageLocale} from "@/lib/site-content/model";
import {photoSlots,type PhotoSlot} from "@/lib/site-content/photo-slots";
import type {PhotoState} from "../photos/photo-manager";
import {sitePageAction} from "../actions";
import ui from "./about-editor.module.css";

const langs:Record<PageLocale,string>={bg:"Български",en:"English",el:"Ελληνικά",sr:"Srpski"};
const fallback:Record<PhotoSlot,string>={office:"/images/about-editorial/about-sales-fleet.webp",
 service:"/images/service-editorial/service-workshop.webp",transport:"/images/transport-editorial/transport-white-lowloader.webp"};
export function AboutEditor({initial,version,photos,canPublish,hasDraft}:{initial:PageContent;version:number;photos:Record<PhotoSlot,PhotoState>;canPublish:boolean;hasDraft:boolean}){
 const [content,setContent]=useState(initial),[locale,setLocale]=useState<PageLocale>("bg");
 const [selected,setSelected]=useState(-1),[tab,setTab]=useState<"text"|"image">("text");
 const [states,setStates]=useState(photos),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const count=content.bg.sections.length;
 const index=selected-(count===7?1:0);
 const slot:PhotoSlot|undefined=selected<0?undefined:photoSlots[index];
 const state=slot?states[slot]:undefined;
 const heading=selected<0?content[locale].title:content[locale].sections[selected]?.heading??"";
 const body=selected<0?content[locale].lead:content[locale].sections[selected]?.body??"";
 const dirty=JSON.stringify(content)!==JSON.stringify(initial);
 function edit(field:"heading"|"body",value:string){
  setContent(old=>{
   const page=old[locale];
   if(selected<0)return {...old,[locale]:{...page,[field==="heading"?"title":"lead"]:value}};
   return {...old,[locale]:{...page,sections:page.sections.map((s,i)=>i===selected?{...s,[field]:value}:s)}};
  });
 }
 function select(i:number){setSelected(i);setTab("text");setMessage("");}
 async function upload(file:File){
  if(!slot||!state)return;
  setBusy(true);setMessage("");
  try{
   const form=new FormData();form.set("file",file);form.set("slot",slot);form.set("version",String(state.version));
   const res=await fetch("/api/admin/site-about-photo",{method:"POST",body:form});
   if(!res.ok)throw Error();
   const data=await res.json() as PhotoState;
   setStates(old=>({...old,[slot]:data}));setMessage("Снимката е запазена като чернова.");
  }catch{setMessage("Качването не успя. Проверете формата, размера до 8 MB и версията.");}
  finally{setBusy(false);}
 }
 async function publishPhoto(){
  if(!slot||!state||!window.confirm("Да публикуваме ли снимката?"))return;
  setBusy(true);setMessage("");
  try{
   const res=await fetch("/api/admin/site-about-photo",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({slot,action:"publish",version:state.version})});
   if(!res.ok)throw Error();
   const data=await res.json() as PhotoState;
   setStates(old=>({...old,[slot]:data}));setMessage("Снимката е публикувана.");
  }catch{setMessage("Публикуването не успя. Обновете страницата.");}
  finally{setBusy(false);}
 }
 function photoSrc(s:PhotoSlot){const st=states[s];return st&&(st.draft||st.published)?
  "/api/admin/site-about-photo?slot="+s+"&variant="+(st.draft?"draft":"published")+"&v="+st.version:fallback[s];}
 const src=slot?photoSrc(slot):selected<0?"/images/about-editorial/about-diverse-hero.webp":null;
 return <div className={ui.editor}>
  <header className={ui.bar}><div><h2>Визуален редактор · За нас</h2><small>Текстове v{version} · Снимките се публикуват отделно</small></div>
   <div className={ui.actions}><button type="submit" form="about-text" disabled={busy}>Запази текстовете</button>
    {canPublish&&<form action={sitePageAction}><input type="hidden" name="action" value="publish"/>
     <input type="hidden" name="slug" value="about"/><input type="hidden" name="version" value={version}/>
     <button disabled={!hasDraft||dirty||busy}>Публикувай текстовете</button></form>}
   </div>
  </header>
  {message&&<p role="status">{message}</p>}
  <div className={ui.workspace}>
   <section className={ui.panel}><h3>Секции на страницата</h3>
    {[-1,...content.bg.sections.map((_,i)=>i)].map(i=>{
     const s=photoSlots[i-(count===7?1:0)];
     return <button type="button" className={ui.card} key={i} aria-pressed={selected===i} disabled={busy} onClick={()=>select(i)}>
      {i<0||s?<Image src={i<0?"/images/about-editorial/about-diverse-hero.webp":photoSrc(s!)} alt="" width={90} height={60} unoptimized/>:<span className={ui.icon}>Т</span>}
      <span>{i<0?"Начална снимка и заглавие":content[locale].sections[i]?.heading}</span>
     </button>;
    })}
   </section>
   <section className={ui.panel}>
    <h3>{selected<0?"Начало":heading}</h3>
    <div className={ui.actions}><button type="button" aria-pressed={tab==="text"} onClick={()=>setTab("text")}>Текст</button>
     <button type="button" aria-pressed={tab==="image"} onClick={()=>setTab("image")}>Снимка</button><button type="button" aria-pressed={tab==="image"} onClick={()=>{setTab("image");window.dispatchEvent(new Event("open-site-image-library"));}}>От библиотеката</button></div>
    <div className={ui.preview}>{src&&<Image src={src} width={600} height={300} alt="Преглед" unoptimized/>}
     <strong>{heading}</strong><p>{body}</p></div>
    {tab==="image"&&!!slot&&<ImagePicker onSelect={upload} canDelete={canPublish} currentSrc={src} scope={"about-"+slot} disabled={busy}/>}
    {tab==="text"?<div className={ui.fields}>
     <label>Език<select value={locale} onChange={e=>setLocale(e.target.value as PageLocale)}>{pageLocales.map(l=><option key={l} value={l}>{langs[l]}</option>)}</select></label>
     <label>Заглавие<input value={heading} maxLength={160} onChange={e=>edit("heading",e.target.value)}/></label>
     <label>Текст<textarea value={body} rows={5} maxLength={selected<0?1200:3000} onChange={e=>edit("body",e.target.value)}/></label>
    </div>:slot?<div className={ui.fields}>
     <label className={ui.upload}>Избери снимка<BulgarianFileInput accept="image/jpeg,image/png,image/webp" disabled={busy}
      onChange={e=>{const f=e.target.files?.[0];if(f)void saveThenUse(f,upload,"about-"+slot);e.target.value="";}}/></label>
     <small>JPG, PNG или WebP до 8 MB</small>
     {canPublish&&<button type="button" disabled={busy||!state?.draft} onClick={()=>void publishPhoto()}>Публикувай снимката</button>}
    </div>:<p>За тази секция няма отделно поле за снимка в текущото оформление.</p>}
   </section>
  </div>
  <form id="about-text" action={sitePageAction}>
   <input type="hidden" name="action" value="save"/><input type="hidden" name="slug" value="about"/>
   <input type="hidden" name="version" value={version}/><input type="hidden" name="sectionCount" value={count}/>
   {pageLocales.map(l=><div key={l}><input type="hidden" name={l+".title"} value={content[l].title}/>
    <input type="hidden" name={l+".lead"} value={content[l].lead}/>
    {content[l].sections.map((s,i)=><div key={i}><input type="hidden" name={l+"."+i+".heading"} value={s.heading}/>
     <input type="hidden" name={l+"."+i+".body"} value={s.body}/></div>)}
   </div>)}
  </form>
 </div>;
}
