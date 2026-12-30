"use client";
import {useEffect,useState,useRef,type InputHTMLAttributes} from "react";
import {projectImages} from "@/lib/site-content/project-images";
import styles from "./image-picker.module.css";

type Asset={id:string;title:string;createdAt:string;scope:string|null};
const endpoint="/api/admin/site-image-library";
const names:Record<string,string>={
 "boom-lifts-v2":"Стрелови платформи · V2","boom-lifts":"Стрелови платформи","cranes-v2":"Кранове · V2","cranes":"Кранове",
 "excavators-v2":"Багери","heavy-transport-v2":"Тежък транспорт","scissor-lifts-v2":"Ножични платформи · V2",
 "scissor-lifts":"Ножични платформи","telehandlers-v2":"Телескопични товарачи","tracked-lifts":"Верижни платформи",
 "trailer-lifts":"Ремаркета с платформа","truck-lifts-v2":"Автовишки · V2","truck-lifts":"Автовишки",
 "about-diverse-hero":"За нас · Начална","about-hero":"За нас · Сграда","about-office":"За нас · Офис",
 "about-sales-fleet":"За нас · Парк","contacts-yard":"Контакти · База",
 rentals:"Наеми",sales:"Продажби",service:"Сервиз",transport:"Транспорт",projects:"Проекти",
 "service-hero":"Сервиз · Начална","service-repair":"Ремонт","service-inspection":"Прегледи",
 "service-mobile":"Мобилен сервиз","service-workshop":"Сервизна база",
 "mobile-service-site":"Мобилен сервиз · Обект","project-hero":"Проекти · Начална",
 "project-facade":"Проекти · Обект","project-warehouse":"Проекти · Хале",
 "project-delivery":"Проекти · Доставка","project-delivery-white":"Доставка · Бял камион",
 "project-delivery-livery-v3":"Проекти · Транспорт","transport-lowloader":"Транспорт · Ниска платформа",
 "transport-white-lowloader":"Транспорт · Бяла кабина"
};
function titleFor(path:string){
 const key=path.split("/").pop()!.replace(/\.webp$/,"");
 return names[key]??("Каталог · "+key.replaceAll("-"," "));
}
const assetUrl=(id:string)=>endpoint+"?id="+encodeURIComponent(id);
async function readFile(url:string,name:string){
 const r=await fetch(url,{cache:"no-store"});
 if(!r.ok)throw Error();
 const blob=await r.blob();
 if(!["image/jpeg","image/png","image/webp"].includes(blob.type))throw Error();
 return new File([blob],name.replace(/[^\p{L}\p{N}._-]/gu,"_")+".webp",{type:blob.type});
}
export function BulgarianFileInput(props:InputHTMLAttributes<HTMLInputElement>){
 const [name,setName]=useState("");
 return <span className={styles.fileControl}>
  <span className={styles.fileButton}>Избери файл</span>
  <span className={styles.fileName}>{name||"Няма избран файл"}</span>
  <input {...props} type="file" aria-label="Избери файл със снимка" onChange={e=>{
   setName(e.target.files?.[0]?.name??"");props.onChange?.(e);
  }}/>
 </span>;
}
export function ImagePicker({onSelect,canDelete=false,currentSrc,scope,disabled=false,standalone=false}:{
 onSelect?:(file:File)=>void|Promise<void>;canDelete?:boolean;currentSrc?:string|null;scope?:string;disabled?:boolean;standalone?:boolean
}){
 const previewRef=useRef<HTMLDialogElement>(null);
 const [preview,setPreview]=useState<{url:string;title:string}|null>(null);
 const [assets,setAssets]=useState<Asset[]>([]),[tab,setTab]=useState<"library"|"project">("library");
 const [onlyScope,setOnlyScope]=useState(false);
 const [query,setQuery]=useState(""),[title,setTitle]=useState(""),[file,setFile]=useState<File|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[loaded,setLoaded]=useState(false);
 const [open,setOpen]=useState(true);
 useEffect(()=>{
  if(!open)return;
  let active=true;
  fetch(endpoint,{cache:"no-store"}).then(async r=>{
   if(!r.ok)throw Error();
   const data=await r.json() as Asset[];
   if(active){setAssets(data);setLoaded(true);}
  }).catch(()=>{if(active){setMessage("Библиотеката не е достъпна. Проверете SQL миграцията и правата.");setLoaded(false);}});
  return ()=>{active=false;};
 },[open]);
 async function save(source:File|null,name:string){
  if(!source||!name.trim())return;
  setBusy(true);setMessage("");
  try{
   const form=new FormData();form.set("file",source);form.set("title",name.trim());if(scope)form.set("scope",scope);
   const r=await fetch(endpoint,{method:"POST",body:form});
   if(!r.ok)throw Error();
   const row=await r.json() as Asset;
   setAssets(old=>[row,...old]);setFile(null);setTitle("");setTab("library");setMessage("Снимката е запазена в библиотеката.");
  }catch{setMessage("Запазването не успя. Проверете формата, размера до 8 MB и миграцията.");}
  finally{setBusy(false);}
 }
 async function choose(url:string,name:string){
  if(!onSelect)return;
  setBusy(true);setMessage("");
  try{
   const f=await readFile(url,name);
   await onSelect(f);
   setMessage("Изборът е изпратен към черновата на блока. Проверете съобщението на редактора.");
  }catch{setMessage("Снимката не можа да се зареди.");}
  finally{setBusy(false);}
 }
 async function remove(id:string){
  if(!window.confirm("Да изтрием ли окончателно тази снимка от библиотеката? Копията в блоковете остават."))return;
  setBusy(true);setMessage("");
  try{
   const r=await fetch(endpoint,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
   if(!r.ok)throw Error();
   const data=await r.json() as {storageRemoved:boolean};
   setAssets(old=>old.filter(a=>a.id!==id));
   setMessage(data.storageRemoved?"Снимката е изтрита от библиотеката.":"Записът е премахнат, но файлът в хранилището изисква проверка.");
  }catch{setMessage("Изтриването не успя.");}
  finally{setBusy(false);}
 }
 async function saveCurrent(){
  if(!currentSrc||!title.trim())return;
  setBusy(true);
  try{const f=await readFile(currentSrc,"current");await save(f,title);}
  catch{setMessage("Текущата снимка не можа да се зареди.");}
  finally{setBusy(false);}
 }
 async function saveProject(url:string,name:string){
  setBusy(true);setMessage("");
  try{const f=await readFile(url,name);await save(f,name);}
  catch{setMessage("Снимката от проекта не можа да се зареди.");}
  finally{setBusy(false);}
 }
 const UploadContainer=standalone?"details":"div";
 const q=query.trim().toLocaleLowerCase("bg");
 const rows=tab==="library"?assets.filter(a=>!onlyScope||!scope||a.scope===scope).map(a=>({id:a.id,title:a.title,url:assetUrl(a.id)})):
  projectImages.map(p=>({id:p,title:titleFor(p),url:p}));
 return <section className={standalone?`${styles.root} ${styles.standalone}`:styles.root}>
  {!standalone&&<button type="button" className={styles.toggle} onClick={()=>setOpen(!open)} aria-expanded={open}>
   {open?"Затвори библиотеката":"Избери от библиотеката"}</button>}
  <dialog ref={previewRef} className={styles.dialog} onClose={()=>setPreview(null)}>
   {preview&&<><strong>{preview.title}</strong>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={preview.url} alt={preview.title}/>
   </>}
   <button type="button" onClick={()=>previewRef.current?.close()}>Затвори прегледа</button>
  </dialog>
  {open&&<div className={styles.body}>
   {!standalone&&<p className={styles.help}>За да поставите снимка на сайта, отворете редактора на съответната страница, изберете блока и натиснете „Използвай като чернова“.</p>}
   <div className={styles.tabs}>
    <button type="button" aria-pressed={tab==="library"} onClick={()=>setTab("library")}>Моята библиотека</button>
    <button type="button" aria-pressed={tab==="project"} onClick={()=>setTab("project")}>Снимки от проекта</button>
   </div>
   {tab==="library"&&scope&&<label><span><input type="checkbox" checked={onlyScope} onChange={e=>setOnlyScope(e.target.checked)}/> Само варианти за този блок</span></label>}
   <div className={standalone?styles.libraryTools:undefined}>
   <label>Търси снимка<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Име на снимка"/></label>
   {tab==="library"&&!loaded&&<p>Зареждане на библиотеката…</p>}
   <UploadContainer className={standalone?styles.uploadDetails:undefined}>
    {standalone&&<summary>Добави снимка</summary>}
   <div className={styles.upload}>
    <label>Име на снимката<input maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Нова снимка<BulgarianFileInput accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
    <button type="button" disabled={busy||!file||!title.trim()} onClick={()=>void save(file,title)}>Запази в библиотеката</button>
    {currentSrc&&<button type="button" disabled={busy||!title.trim()} onClick={()=>void saveCurrent()}>Запази текущата снимка в библиотеката</button>}
    <small>JPG, PNG или WebP до 8 MB. Снимките се пазят за повторно използване.</small>
   </div>
   </UploadContainer>
   </div>
   {standalone&&<p className={styles.resultCount} role="status">
    Намерени снимки · {rows.filter(a=>a.title.toLocaleLowerCase("bg").includes(q)).length}
   </p>}
   {standalone&&q&&!rows.some(a=>a.title.toLocaleLowerCase("bg").includes(q))&&
    <p>Няма снимки с това име. Опитайте друго търсене.</p>}
   <div className={styles.grid}>{rows.filter(a=>a.title.toLocaleLowerCase("bg").includes(q)).map(a=>
    <article key={a.id} className={styles.card}>
     <button type="button" className={styles.zoom} onClick={()=>{setPreview({url:a.url,title:a.title});previewRef.current?.showModal();}}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={a.url} alt={a.title} loading="lazy"/></button>
     <strong>{a.title}</strong>
<div className={styles.cardActions}>
 <button type="button" onClick={()=>{setPreview({url:a.url,title:a.title});previewRef.current?.showModal();}}>Преглед</button>
     {tab==="project"&&<button type="button" disabled={busy} onClick={()=>void saveProject(a.url,a.title)}>Запази в библиотеката</button>}
     {onSelect&&<button type="button" disabled={busy||disabled} onClick={()=>void choose(a.url,a.title)}>Използвай като чернова</button>}
     {tab==="library"&&canDelete&&<button type="button" className={styles.delete} disabled={busy} onClick={()=>void remove(a.id)}>Изтрий от библиотеката</button>}
    </div>
</article>)}</div>
   {tab==="library"&&loaded&&!assets.length&&<p>Все още няма качени снимки.</p>}
   {message&&<p role="status">{message}</p>}
  </div>}
 </section>;
}

export async function saveThenUse(file:File,onApply:(file:File)=>void|Promise<void>,scope?:string){
 try{
  const form=new FormData();form.set("file",file);if(scope)form.set("scope",scope);
  form.set("title",file.name.replace(/\.[^.]+$/,"").slice(0,160)||"Нова снимка");
  const r=await fetch(endpoint,{method:"POST",body:form});
  if(!r.ok)throw Error();
 }catch{window.alert("Снимката не можа да се запази в библиотеката. Проверете миграцията, формата и размера.");return;}
 await onApply(file);
}
