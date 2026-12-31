"use client";
import {useState,useTransition} from "react";
import {locales,localeNames,type Locale} from "@/config/locales";
import {pageImages,type ImageDescription,type CustomContent,type CustomRecord} from "@/lib/custom-pages/model";
import {type Block,type BlockKind,kinds,labels,templates,newBlock,imageSrc} from "@/lib/custom-pages/blocks";
import {changeTemplate} from "@/lib/custom-pages/template-change";
import {DevicePreview} from "./device-preview";
import {TemplatePicker,type Choice} from "./template-picker";
import {projectImages} from "@/lib/site-content/project-images";
import {savePage,uploadCover} from "./actions";
import styles from "./custom.module.css";
import ui from "./blocks.module.css";

function ImagePicker({images,onChange,multiple=false,disabled}:{images:string[];onChange:(v:string[])=>void;multiple?:boolean;disabled:boolean}){
 const [selected,setSelected]=useState("");
 const [busy,start]=useTransition();
 const [error,setError]=useState("");
 const [filename,setFilename]=useState("");
 function add(s:string){
  if(!s)return;
  onChange(multiple?[...images,s].slice(0,6):[s]);setSelected("");
 }
 function upload(file?:File){
  if(!file)return;
  setFilename(file.name);
  const f=new FormData();f.set("file",file);
  start(async()=>{try{const r=await uploadCover(f);if(r.cover){add(r.cover);setError("");}else setError(r.error??"Качването не успя.");}catch{setError("Качването не успя.");}});
 }
 return <div className={ui.picker}>
  <label>Снимка от проекта<select value={selected} onChange={e=>add(e.target.value)} disabled={disabled||busy||multiple&&images.length>=6}>
   <option value="">Избери снимка</option>{projectImages.map(p=><option key={p} value={p}>{p.split("/").pop()}</option>)}
  </select></label>
  <div className={ui.fileRow}><label className={ui.fileButton}>Избери снимка
   <input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||busy||multiple&&images.length>=6} onChange={e=>{upload(e.target.files?.[0]);e.target.value="";}}/>
  </label><small>{filename||"JPG, PNG, WebP · до 1 MB"}</small></div>
  <div className={ui.thumbs}>{images.map((s,i)=><div key={s+i}>
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={imageSrc(s)} alt=""/>
   <button type="button" aria-label={"Премахни снимка "+(i+1)} disabled={disabled||busy} onClick={()=>onChange(images.filter((_,n)=>n!==i))}>Премахни</button>
  </div>)}</div>
  {error&&<p role="alert">{error}</p>}
 </div>;
}

export function CustomEditor({initial,fallback,canPublish}:{initial:CustomRecord;fallback:CustomContent;canPublish:boolean}){
 const [saved,setSaved]=useState(initial.draft??initial.published??fallback);
 const [content,setContent]=useState(saved);
 const [version,setVersion]=useState(initial.version);
 const [published,setPublished]=useState(initial.publishedVersion);
 const [locale,setLocale]=useState<Locale>("bg"),[message,setMessage]=useState("");
 const [preview,setPreview]=useState(false),[kind,setKind]=useState<BlockKind>("text");
 const [pending,start]=useTransition();
 const [templateUndo,setTemplateUndo]=useState<{before:CustomContent;after:CustomContent}|null>(null);
 const dirty=JSON.stringify(content)!==JSON.stringify(saved);
 const blocks=content.blocks??[];
 function hero(key:"title"|"lead"|"body",value:string){
  setContent(c=>({...c,texts:{...c.texts,[locale]:{...c.texts[locale],[key]:value}}}));
 }
 function update(id:string,patch:Partial<Block>){
  setContent(c=>({...c,blocks:(c.blocks??[]).map(b=>b.id===id?{...b,...patch}:b)}));
 }
 function blockText(b:Block,key:"title"|"lead"|"body",value:string){
  update(b.id,{texts:{...b.texts,[locale]:{...b.texts[locale],[key]:value}}});
 }
 function move(i:number,by:number){
  const next=[...blocks];[next[i],next[i+by]]=[next[i+by],next[i]];
  setContent(c=>({...c,blocks:next}));
 }
 function applyTemplate(t:Choice){
  if((content.template??"blank")===t)return;
  if(!window.confirm("Да сменим ли образеца? Съществуващите блокове, текстове и снимки ще се запазят. Можете да отмените смяната."))return;
  const after=changeTemplate(content,t,newBlock,templates);
  setTemplateUndo({before:content,after});setContent(after);
  setMessage("Образецът е сменен. Промените още не са запазени.");
 }
 function undoTemplate(){
  if(!templateUndo)return;
  if(JSON.stringify(content)!==JSON.stringify(templateUndo.after)&&!window.confirm("Отмяната ще замени и редакциите след смяната. Да продължим ли?"))return;
  setContent(templateUndo.before);setTemplateUndo(null);
  setMessage("Предишният образец и съдържанието са възстановени. Запазете черновата при нужда.");
 }
 function describe(src:string,patch:Partial<ImageDescription>){
  setContent(c=>{
   const used=new Set([c.cover,...(c.blocks??[]).flatMap(b=>b.images)]);
   const kept=Object.fromEntries(Object.entries(c.imageDescriptions??{}).filter(([key])=>used.has(key)));
   const old=kept[src]??{decorative:false,alt:{bg:"",en:"",el:"",sr:""}};
   return {...c,imageDescriptions:{...kept,[src]:{...old,...patch}}};
  });
 }
 function submit(publish:boolean){
  start(async()=>{
   try{const r=await savePage(initial.slug,version,content,publish);
    if(r.error){setMessage(r.error);return;}
    if(r.version!==undefined){setVersion(r.version);if(publish)setPublished(r.version);else setSaved(content);}
    setMessage(publish?"Страницата е публикувана.":"Черновата е запазена.");
   }catch{setMessage("Действието не успя. Опитайте отново.");}
  });
 }
 return <div className={styles.editor}>
  <header className={styles.toolbar}><div><h1>{content.texts.bg.title||initial.slug}</h1>
   <div className={ui.metadata}>
  <span>Адрес <b>/{initial.slug}</b></span>
  <span>Версия <b>{version}</b></span>
  <span className={ui.status} data-state={dirty?"dirty":published===version?"published":"draft"}>
    {dirty?"Незапазени промени":published===version?"Публикувано":"Чернова"}
  </span>
</div></div>
   <div className={styles.actions}><button onClick={()=>setPreview(!preview)}>{preview?"Редактиране":"Преглед"}</button>
    <button disabled={pending||!dirty} onClick={()=>submit(false)}>Запази чернова</button>
    {canPublish&&<button disabled={pending||dirty||published===version} onClick={()=>submit(true)}>Публикувай</button>}</div>
  </header>
  {message&&<p role="status">{message}</p>}
  <section className={ui.language}><label>Език<select value={locale} onChange={e=>setLocale(e.target.value as Locale)}>{locales.map(l=><option key={l} value={l}>{localeNames[l]}</option>)}</select></label></section>
  {preview?<div className={ui.preview}><DevicePreview content={content} locale={locale}/></div>:<>
   <div className={ui.workspace}><div className={ui.controls}>
      <section className={styles.panel}><h2>Образец на страницата</h2>
    <p>Избери подредба по реална страница. Твоите текстове и снимки се запазват при смяна на образеца.</p>
    <TemplatePicker selected={content.template} onSelect={applyTemplate}/>
    {templateUndo&&<button type="button" disabled={pending} onClick={undoTemplate}>Отмени смяната</button>}
   </section>
   <section className={styles.panel}><h2>Горна визия</h2>
    <label>Заглавие<input maxLength={100} value={content.texts[locale].title} onChange={e=>hero("title",e.target.value)}/></label>
    <label>Подзаглавие<textarea maxLength={500} value={content.texts[locale].lead} onChange={e=>hero("lead",e.target.value)}/></label>
    <ImagePicker images={content.cover?[content.cover]:[]} disabled={pending} onChange={v=>setContent(c=>({...c,cover:v[0]??""}))}/>
    <label>Въведение / основен текст<textarea rows={4} maxLength={30000} value={content.texts[locale].body} onChange={e=>hero("body",e.target.value)}/></label>
   </section>
   {pageImages(content).length>0&&<section className={styles.panel}><h2>Достъпност на снимките</h2>
    <p>За информативни снимки въведете описание на всеки език. За декоративни оставете alt празен.</p>
    {pageImages(content).map((src,i)=>{
     const d=content.imageDescriptions?.[src];
     return <fieldset key={src} className={ui.altField}><legend>Снимка {i+1}</legend>
      <small>{src.startsWith("upload:")?src.slice(7):src.split("/").pop()}</small>
      <label className={ui.check}><input type="checkbox" checked={d?.decorative??false} onChange={e=>describe(src,{decorative:e.target.checked})}/> Декоративна снимка</label>
      <label>Alt описание · {localeNames[locale]}<textarea maxLength={300} disabled={d?.decorative??false} value={d?.alt[locale]??""}
       onChange={e=>describe(src,{alt:{bg:"",en:"",el:"",sr:"",...d?.alt,[locale]:e.target.value}})}/></label>
     </fieldset>;
    })}
   </section>}
   <section className={styles.panel}><h2>Блокове</h2>
    {blocks.map((b,i)=><details className={ui.block} key={b.id}>
     <summary>{i+1}. {labels[b.kind]} <small>{b.texts[locale].title||"Без заглавие"} · {b.visible?"Видим":"Скрит"}</small></summary>
     <div className={ui.blockBody}><header className={ui.blockHead}><strong>{i+1}. {labels[b.kind]}</strong>
      <div className={styles.actions}>
       <button disabled={i===0} onClick={()=>move(i,-1)} aria-label="Премести нагоре">↑</button>
       <button disabled={i===blocks.length-1} onClick={()=>move(i,1)} aria-label="Премести надолу">↓</button>
       <button onClick={()=>{if(window.confirm("Да премахнем ли блока?"))setContent(c=>({...c,blocks:(c.blocks??[]).filter(x=>x.id!==b.id)}));}}>Премахни</button>
      </div></header>
     <label className={ui.check}><input type="checkbox" checked={b.visible} onChange={e=>update(b.id,{visible:e.target.checked})}/> Показвай блока</label>
     <label>Заглавие<input maxLength={100} value={b.texts[locale].title} onChange={e=>blockText(b,"title",e.target.value)}/></label>
     <label>Кратък текст<textarea maxLength={500} value={b.texts[locale].lead} onChange={e=>blockText(b,"lead",e.target.value)}/></label>
     <label>Основен текст<textarea rows={4} maxLength={30000} value={b.texts[locale].body} onChange={e=>blockText(b,"body",e.target.value)}/></label>
     {(b.kind==="image-left"||b.kind==="image-right"||b.kind==="gallery")&&<ImagePicker images={b.images} multiple={b.kind==="gallery"} disabled={pending} onChange={images=>update(b.id,{images})}/>}
     {b.kind==="contact"&&<label>Връзка<input placeholder="/bg/contacts" value={b.url} maxLength={500} onChange={e=>update(b.id,{url:e.target.value})}/><small>Път в сайта или HTTPS адрес.</small></label>}
    </div></details>)}
    <div className={ui.add}><select aria-label="Вид на новия блок" value={kind} onChange={e=>setKind(e.target.value as BlockKind)}>{kinds.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select>
     <button disabled={blocks.length>=20} onClick={()=>setContent(c=>({...c,blocks:[...(c.blocks??[]),newBlock(kind)]}))}>+ Добави блок</button></div>
   </section>
  </div><aside className={ui.live}><h2>Преглед на живо</h2><DevicePreview content={content} locale={locale}/></aside></div>
  </>}
  <small>За публикуване са нужни заглавия на четирите езика. Връзка в менюто се добавя отделно.</small>
 </div>;
}
