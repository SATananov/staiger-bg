"use client";
import {useState} from "react";
import {brandSections,defaultBranding,validBranding,type BrandingSettings,type BrandSection} from "@/lib/site-branding/branding";
import styles from "./editor.module.css";
type Content={settings:BrandingSettings;logoKey:string|null};
type RecordInfo={draft:Content|null;published:Content|null;version:number;publishedVersion:number|null};
const labels:Record<BrandSection,string>={home:"Начало",rentals:"Наеми",sales:"Продажби",service:"Сервиз",transport:"Транспорт",projects:"Проекти",about:"За нас",contacts:"Контакти"};
const positions=[["top-left","Горе вляво"],["top-right","Горе вдясно"],["center","Център"],["bottom-left","Долу вляво"],["bottom-right","Долу вдясно"]] as const;
export function BrandingEditor({initial,canPublish}:{initial:RecordInfo;canPublish:boolean}){
 const [record,setRecord]=useState(initial);
 const [content,setContent]=useState<Content>(initial.draft??initial.published??{settings:defaultBranding,logoKey:null});
 const [preview,setPreview]=useState("");
 const [sample,setSample]=useState("/images/demo/slides/sales.webp");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const s=content.settings;
 const dirty=JSON.stringify(content)!==JSON.stringify(record.draft??record.published??{settings:defaultBranding,logoKey:null});
 const canSend=!!record.draft&&JSON.stringify(record.draft)!==JSON.stringify(record.published)&&!dirty;
 function change(patch:Partial<BrandingSettings>){setContent(old=>({...old,settings:{...old.settings,...patch}}));}
 async function upload(file:File|undefined){
  if(!file)return;
  setBusy(true);setMessage("");
  try{
   const form=new FormData();form.set("file",file);
   const r=await fetch("/api/admin/site-branding",{method:"POST",body:form});
   if(!r.ok)throw Error();
   const data=await r.json() as {logoKey:string};
   const url=URL.createObjectURL(file);
   setPreview(old=>{if(old.startsWith("blob:"))URL.revokeObjectURL(old);return url;});
   setContent(old=>({...old,logoKey:data.logoKey}));setMessage("Логото е качено. Запазете черновата.");
  }catch{setMessage("Качването не успя. Използвайте PNG, JPG, WebP или безопасно SVG до 4 MB.");}
  finally{setBusy(false);}
 }
 async function selectProjectLogo(){
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/admin/site-branding",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"use-project-logo"})});
   if(!r.ok)throw Error();
   const data=await r.json() as {logoKey:string};
   setPreview(old=>{if(old.startsWith("blob:"))URL.revokeObjectURL(old);return "/images/brand/logo-master-white.svg";});
   setContent(old=>({...old,logoKey:data.logoKey}));setMessage("Избрано е логото от проекта. Запазете черновата.");
  }catch{setMessage("Логото от проекта не можа да се зареди. Проверете дали файлът е наличен.");}
  finally{setBusy(false);}
 }
 function chooseSample(file:File|undefined){
  if(!file)return;
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)){setMessage("Изберете PNG, JPG или WebP.");return;}
  setSample(old=>{if(old.startsWith("blob:"))URL.revokeObjectURL(old);return URL.createObjectURL(file);});
 }
 async function submit(action:"save"|"publish"){
  if(action==="save"&&(!validBranding(s)||(s.enabled&&!content.logoKey))){setMessage("Качете лого преди включване на брандирането.");return;}
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/admin/site-branding",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,version:record.version,content:action==="save"?content:null})});
   if(!r.ok)throw Error();
   const next=await r.json() as RecordInfo;setRecord(next);
   if(preview.startsWith("blob:"))URL.revokeObjectURL(preview);
   setPreview("");setMessage(action==="save"?"Черновата е запазена.":"Брандирането е публикувано.");
  }catch{setMessage("Промяната не успя. Обновете страницата и проверете миграцията и правата.");}
  finally{setBusy(false);}
 }
 const logo=preview||(content.logoKey?"/api/site-branding/logo?draft=1&v="+record.version:"/images/brand/logo-master-white.svg");
 const placement=s.position==="center"?{left:"50%",top:"50%",transform:"translate(-50%,-50%)"}:{
  ...(s.position.endsWith("left")?{left:s.margin+"%"}:{right:s.margin+"%"}),
  ...(s.position.startsWith("top")?{top:s.margin+"%"}:{bottom:s.margin+"%"})
 };
 return <div className={styles.editor}>
  <header className={styles.toolbar}><div><h1>Брандиране на сайта</h1><small>Версия {record.version} · {dirty?"Незапазени промени":"Запазено"}</small></div>
   <div className={styles.actions}><button disabled={busy||!dirty} onClick={()=>void submit("save")}>Запази чернова</button>
    <button disabled={busy||!canPublish||!canSend} onClick={()=>void submit("publish")}>Публикувай</button></div></header>
  {message&&<p role="status">{message}</p>}
  <div className={styles.columns}>
   <section className={styles.panel}><h2>Преглед</h2>
    <div className={styles.headerPreview}>{logo?
     // eslint-disable-next-line @next/next/no-img-element
     <img src={logo} alt="Лого"/>:<strong>STAIGER <em>BG</em></strong>}</div>
    <div className={styles.sample} onPointerDown={e=>{
     if(!s.enabled)return;
     const r=e.currentTarget.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
     change({position:x>.35&&x<.65&&y>.35&&y<.65?"center":y<.5?(x<.5?"top-left":"top-right"):(x<.5?"bottom-left":"bottom-right")});
    }}>
     {/* eslint-disable-next-line @next/next/no-img-element */}
     <img src={sample} alt="Снимка за пробен преглед"/>
     {logo&&s.enabled&&
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logo} alt="" style={{position:"absolute",width:s.size+"%",height:"auto",opacity:s.opacity/100,...placement}}/>}
    </div>
    <div className={styles.headerPreview}>Футър · Преглед на логото</div>
    <label className={styles.fileButton}>Избери снимка за тест
     <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>chooseSample(e.target.files?.[0])}/>
    </label>
    <button className={styles.secondary} type="button" onClick={()=>setSample(old=>{if(old.startsWith("blob:"))URL.revokeObjectURL(old);return "/images/demo/slides/sales.webp";})}>Върни примерната снимка</button>
    <p>Снимката за тест остава в браузъра. Логото се сменя в хедъра и футъра на всички езици след публикуване.</p>
   </section>
   <section className={styles.panel}><h2>Настройки</h2>
    <button className={styles.secondary} type="button" disabled={busy} onClick={()=>void selectProjectLogo()}>Използвай логото от проекта</button>
    <label className={styles.fileButton}>Избери друго лого
     <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={busy} onChange={e=>void upload(e.target.files?.[0])}/>
    </label>
    <small>Изберете файл от компютъра само ако искате друго лого. PNG, JPG, WebP или опростено SVG до 4 MB.</small>
    <label className={styles.check}><input type="checkbox" checked={s.enabled} onChange={e=>change({enabled:e.target.checked})}/> Брандирай публичните снимки</label>
    <label>Позиция<select value={s.position} onChange={e=>change({position:e.target.value as BrandingSettings["position"]})}>{positions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    {([["size","Размер на логото",5,40],["opacity","Прозрачност",10,100],["margin","Отстояние",0,15]] as const).map(([key,label,min,max])=>
     <label key={key}>{label} · {s[key]}%<input type="range" min={min} max={max} value={s[key]} onChange={e=>change({[key]:Number(e.target.value)})}/></label>)}
    <fieldset><legend>Секции</legend>{brandSections.map(k=><label key={k} className={styles.check}>
     <input type="checkbox" checked={s.sections.includes(k)} onChange={e=>change({sections:e.target.checked?[...s.sections,k]:s.sections.filter(x=>x!==k)})}/>{labels[k]}</label>)}</fieldset>
   </section>
  </div>
 </div>;
}
