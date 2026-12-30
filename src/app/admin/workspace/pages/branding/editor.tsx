"use client";
import {useState,useRef} from "react";
import {brandSections,defaultBranding,validBranding,brandingPlacement,type BrandingSettings,type BrandSection} from "@/lib/site-branding/branding";
import styles from "./editor.module.css";
type Content={settings:BrandingSettings;logoKey:string|null};
type RecordInfo={draft:Content|null;published:Content|null;version:number;publishedVersion:number|null};
const labels:Record<BrandSection,string>={home:"Начало",rentals:"Наеми",sales:"Продажби",service:"Сервиз",transport:"Транспорт",projects:"Проекти",about:"За нас",contacts:"Контакти"};
const positions=[["top-left","Горе вляво"],["top-right","Горе вдясно"],["center","Център"],["bottom-left","Долу вляво"],["bottom-right","Долу вдясно"]] as const;
function brandingEqual(a:Content|null,b:Content|null){
 const normalize=(v:unknown):unknown=>{
  if(Array.isArray(v))return v.map(normalize);
  if(v!==null&&typeof v==="object"){
   return Object.fromEntries(
    Object.entries(v).sort(([a],[b])=>a.localeCompare(b))
     .map(([k,value])=>[k,normalize(value)])
   );
  }
  return v;
 };
 return JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
}
export function BrandingEditor({initial,canPublish}:{initial:RecordInfo;canPublish:boolean}){
 const [record,setRecord]=useState(initial);
 const [content,setContent]=useState<Content>(initial.draft??initial.published??{settings:defaultBranding,logoKey:null});
 const [preview,setPreview]=useState("");
 const [sample,setSample]=useState("/images/demo/slides/sales.webp");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const drag=useRef<{id:number;dx:number;dy:number}|null>(null);
 const s=content.settings;
 const dirty=!brandingEqual(content,record.draft??record.published??{settings:defaultBranding,logoKey:null});
 const canSend=!!record.draft&&!brandingEqual(record.draft,record.published)&&!dirty;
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
  if(action==="save"&&!validBranding(s)){
   setMessage("Проверете настройките за брандиране.");
   return;
  }
  setBusy(true);setMessage("");
  try{
   let outgoing=content;
   if(action==="save"&&s.enabled&&!content.logoKey){
    const logoResponse=await fetch("/api/admin/site-branding",{
     method:"POST",headers:{"Content-Type":"application/json"},
     body:JSON.stringify({action:"use-project-logo"})
    });
    if(!logoResponse.ok)throw Error("project_logo");
    const result=await logoResponse.json() as {logoKey:string};
    if(!result.logoKey)throw Error("project_logo");
    outgoing={...content,logoKey:result.logoKey};
   }
   const r=await fetch("/api/admin/site-branding",{
    method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,version:record.version,
     content:action==="save"?outgoing:null})
   });
   if(!r.ok)throw Error("save");
   const next=await r.json() as RecordInfo;
   setRecord(next);
   if(action==="save")setContent(outgoing);
   setPreview("");
   setMessage(action==="save"?"Черновата е запазена успешно.":"Брандирането е публикувано.");
  }catch(error){
   setMessage(error instanceof Error&&error.message==="project_logo"
    ?"Проектното лого не можа да се зареди."
    :"Записът не успя. Промените остават в редактора.");
  }finally{setBusy(false);}
 }
 const logo=preview||(content.logoKey?"/api/site-branding/logo?draft=1&v="+record.version:"/images/brand/logo-master-white.svg");
 const [tab,setTab]=useState<"logo"|"images">("logo");
 const placement=brandingPlacement(s);
 return <div className={styles.editor}>
  <header className={styles.toolbar}>
   <h1>Брандиране на сайта</h1>
   <div className={styles.actions}>
    <button type="button" disabled={busy||!dirty}
     onClick={()=>void submit("save")}>Запази</button>
    {canPublish&&<button type="button" disabled={busy||!canSend}
     onClick={()=>void submit("publish")}>Публикувай</button>}
   </div>
  </header>

  {dirty&&<small>Незапазени промени</small>}
  {message&&<p role="status">{message}</p>}

  <nav className={styles.tabs} aria-label="Брандиране">
   <button type="button" aria-pressed={tab==="logo"}
    onClick={()=>setTab("logo")}>Лого</button>
   <button type="button" aria-pressed={tab==="images"}
    onClick={()=>setTab("images")}>Снимки</button>
  </nav>

  <div className={styles.columns}>
   <section className={styles.panel}>
    {tab==="logo"?<>
     <h2>Лого</h2>

     <div className={styles.logoActions}>
      <button className={styles.secondary} type="button"
       disabled={busy} onClick={()=>void selectProjectLogo()}>
       Лого от проекта
      </button>

      <label className={styles.fileButton}>
       Избери друго лого
       <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"
        disabled={busy} onChange={e=>{
         const file=e.target.files?.[0];
         if(file)void upload(file);
         e.target.value="";
        }}/>
      </label>
     </div>

     <small>PNG, JPG, WebP или SVG до 4 MB</small>
    </>:<>
     <h2>Брандиране на снимки</h2>

     <label className={styles.check}>
      <input type="checkbox" checked={s.enabled}
       onChange={e=>change({enabled:e.target.checked})}/>
      Брандирай публичните снимки
     </label>

     <label>Позиция
      <select value={s.position}
       onChange={e=>change(e.target.value==="custom"?{position:"custom",x:50,y:50}:{position:e.target.value as BrandingSettings["position"]})}>
       <option value="custom">Свободна позиция</option>
       {positions.map(([v,l])=><option key={v} value={v}>{l}</option>)}
      </select>
     </label>

     <div className={styles.rangeGrid}>
      {([["size","Размер на логото",5,40],
         ["opacity","Прозрачност",10,100],
         ["margin","Отстояние",0,15]] as const).map(([key,label,min,max])=>
       <label key={key}>
        <span>{label} · {s[key]}%</span>
        <input type="range" min={min} max={max} value={s[key]}
         onChange={e=>change({[key]:Number(e.target.value)})}/>
       </label>
      )}
     </div>

     <fieldset className={styles.sections}>
      <legend>Секции</legend>
      {brandSections.map(k=><label key={k} className={styles.check}>
       <input type="checkbox" checked={s.sections.includes(k)}
        onChange={e=>change({sections:e.target.checked
         ?[...s.sections,k]:s.sections.filter(x=>x!==k)})}/>
       {labels[k]}
      </label>)}
     </fieldset>
    </>}
   </section>

   <aside className={styles.panel}>
    <h2>Преглед</h2>

    {tab==="logo"?<>
     <small>Хедър</small>
     <div className={styles.headerPreview}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="Лого в хедъра"/>
     </div>

     <small>Футър</small>
     <div className={styles.headerPreview}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="Лого във футъра"/>
     </div>
    </>:<>
     <div className={styles.sample}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sample} alt="Тестова снимка" draggable={false}/>
      {s.enabled&&<img src={logo} alt="Премести логото"
       className={styles.draggableLogo} draggable={false}
       style={{position:"absolute",width:s.size+"%",height:"auto",
        maxHeight:"35%",objectFit:"contain",opacity:s.opacity/100,...placement}}
       onPointerDown={e=>{
        if(e.button!==0)return;
        e.preventDefault();
        const r=e.currentTarget.getBoundingClientRect();
        drag.current={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top};
        e.currentTarget.setPointerCapture(e.pointerId);
       }}
       onPointerMove={e=>{
        const d=drag.current,el=e.currentTarget,parent=el.parentElement;
        if(!d||d.id!==e.pointerId||!parent)return;
        const box=parent.getBoundingClientRect(),r=el.getBoundingClientRect();
        const w=Math.max(0,box.width-r.width),h=Math.max(0,box.height-r.height);
        const clamp=(n:number)=>Math.round(Math.max(0,Math.min(100,n))*100)/100;
        const x=w?clamp((e.clientX-box.left-d.dx)/w*100):50;
        const y=h?clamp((e.clientY-box.top-d.dy)/h*100):50;
        change({position:"custom",x,y});
       }}
       onPointerUp={e=>{
        if(drag.current?.id===e.pointerId)drag.current=null;
        if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
       }}
       onPointerCancel={()=>{drag.current=null;}}
       onLostPointerCapture={()=>{drag.current=null;}}
      />}
     </div>
     {s.enabled&&<small>Хванете логото и го преместете върху снимката.</small>}
     <div className={styles.sampleActions}>
      <label className={styles.fileButton}>
       Избери снимка
       <input type="file" accept="image/png,image/jpeg,image/webp"
        onChange={e=>{chooseSample(e.target.files?.[0]);e.target.value="";}}/>
      </label>
      <button className={styles.secondary} type="button" onClick={()=>setSample(old=>{
       if(old.startsWith("blob:"))URL.revokeObjectURL(old);
       return "/images/demo/slides/sales.webp";
      })}>Примерна снимка</button>
     </div>
    </>}
   </aside>
  </div>
 </div>;
}