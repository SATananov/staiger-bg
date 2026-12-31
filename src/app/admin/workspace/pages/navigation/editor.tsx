"use client";
import {useState,useTransition} from "react";
import {locales,localeNames,type Locale} from "@/config/locales";
import {defaultNavigation,newEntry,targets,targetLabel,validNavigation,type Target,type NavEntry,type NavigationContent,type NavRecord} from "@/lib/site-navigation/navigation-model";
import {updateNavigation} from "./actions";
import styles from "./editor.module.css";
type Zone=keyof NavigationContent;
const zones:Record<Zone,string>={header:"Главно меню",footer:"Връзки във футъра",quick:"Бързо меню на телефон"};
const zoneKeys:Zone[]=["header","footer","quick"];
function navigationEqual(a:NavigationContent|null,b:NavigationContent|null){
 const normalize=(v:NavigationContent|null)=>v?(
  ["header","footer","quick"] as const
 ).map(zone=>v[zone].map(item=>({
  id:item.id,target:item.target,url:item.url,
  labels:[item.labels.bg,item.labels.en,item.labels.el,item.labels.sr]
 }))):null;
 return JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
}
export function NavigationEditor({initial,canPublish}:{initial:NavRecord;canPublish:boolean}){
 const [record,setRecord]=useState(initial);
 const [content,setContent]=useState<NavigationContent>(initial.draft??initial.published??defaultNavigation());
 const [zone,setZone]=useState<Zone>("header"),[selected,setSelected]=useState("");
 const [locale,setLocale]=useState<Locale>("bg"),[addTarget,setAddTarget]=useState<Target>("custom");
 const [message,setMessage]=useState(""),[pending,start]=useTransition();
 const [drag,setDrag]=useState<string|null>(null);
 const list=content[zone],entry=list.find(x=>x.id===selected)??list[0];
 const dirty=!navigationEqual(content,record.draft??record.published??defaultNavigation());
 const publishable=!!record.draft&&!navigationEqual(record.draft,record.published)&&!dirty;
 function changeList(next:NavEntry[]){setContent(old=>({...old,[zone]:next}));}
 function move(id:string,to:number){
  const from=list.findIndex(x=>x.id===id);if(from<0||to<0||to>=list.length||from===to)return;
  const next=[...list];const [item]=next.splice(from,1);next.splice(to,0,item);changeList(next);
 }
 function edit(patch:Partial<NavEntry>){if(entry)changeList(list.map(x=>x.id===entry.id?{...x,...patch}:x));}
 function add(){
  const item=newEntry(addTarget,crypto.randomUUID());
  changeList([...list,item]);setSelected(item.id);
 }
 function remove(id:string){
  if(list.length<=1)return;
  const next=list.filter(x=>x.id!==id);changeList(next);if(entry?.id===id)setSelected(next[0].id);
 }
 function selectZone(z:Zone){setZone(z);setSelected("");}
 function submit(action:"save"|"publish"|"use_published"){
  if(action==="save"&&!validNavigation(content)){setMessage("Проверете всички надписи, връзки и броя на елементите.");return;}
  start(async()=>{
   try{
    const result=await updateNavigation(action,action==="save"?content:null,record.version);
    if("error" in result){setMessage(result.error??"Грешка.");return;}
    const next=result.data as NavRecord;setRecord(next);
    if(action==="use_published"&&next.draft)setContent(next.draft);
    setMessage(action==="publish"?"Менюто е публикувано.":"Черновата е запазена.");
   }catch{setMessage("Възникна грешка. Опитайте отново.");}
  });
 }
 const limit=zone==="header"?8:zone==="quick"?4:16;
 return <div className={styles.editor}>
  <header className={styles.toolbar}><div><h1>Меню и футър</h1><small>Версия {record.version} · {dirty?"Незапазени промени":publishable?"Чернова":"Запазено"}</small></div>
   <div className={styles.actions}><button disabled={pending||!dirty} onClick={()=>submit("save")}>Запази чернова</button>
    <button disabled={pending||!canPublish||!publishable} onClick={()=>submit("publish")}>Публикувай</button></div>
  </header>
  {message&&<p role="status">{message}</p>}
  <div className={styles.tabs}>{zoneKeys.map(z=><button key={z} type="button" aria-pressed={zone===z} onClick={()=>selectZone(z)}>{zones[z]}</button>)}</div>
  <section className={styles.livePreview} aria-label="Преглед на избраната подредба">
   <small>Преглед · {zones[zone]} · {localeNames[locale]}</small>
   <div className={styles.previewLinks} data-zone={zone}>
    {list.map(x=><button type="button" key={x.id} aria-pressed={entry?.id===x.id} onClick={()=>setSelected(x.id)}>
     {x.labels[locale]||x.labels.bg||"Нов линк"}{zone==="header"&&(x.target==="rentals"||x.target==="sales")?" ▾":""}
    </button>)}
   </div>
  </section>
  <div className={styles.columns}>
   <section className={styles.panel}><h2>Визуална подредба</h2><p>Плъзнете елементите или използвайте стрелките.</p>
    <div className={styles.preview} data-zone={zone}>
     <strong>STAIGER <em>BG</em></strong>
     {list.map((x,i)=><div key={x.id} className={styles.row} data-selected={entry?.id===x.id}
      onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}}>
      <span className={styles.grip} draggable onDragStart={e=>{setDrag(x.id);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",x.id);}} onDragEnd={()=>setDrag(null)} aria-hidden="true">⠿</span>
      <button className={styles.selectRow} type="button" onClick={()=>setSelected(x.id)}>{x.labels[locale]||x.labels.bg||"Нов линк"}</button>
      <button type="button" aria-label="Нагоре" disabled={i===0} onClick={()=>move(x.id,i-1)}>↑</button>
      <button type="button" aria-label="Надолу" disabled={i===list.length-1} onClick={()=>move(x.id,i+1)}>↓</button>
     </div>)}
    </div>
    <div className={styles.actions}><select aria-label="Вид на новата връзка" value={addTarget} onChange={e=>setAddTarget(e.target.value as Target)}>
     {targets.map(t=><option key={t} value={t}>{t==="custom"?"Външна връзка":t==="internal"?"Вътрешна страница":targetLabel(t,"bg")}</option>)}
    </select><button disabled={list.length>=limit} onClick={add}>Добави връзка</button></div>
    <small>{list.length} от {limit} връзки</small>
   </section>
   <section className={styles.panel}><h2>Настройки на връзката</h2>
    <label>Език на прегледа и надписа<select value={locale} onChange={e=>setLocale(e.target.value as Locale)}>{locales.map(l=><option key={l} value={l}>{localeNames[l]}</option>)}</select></label>
    {entry&&<>
     <label>Страница<select value={entry.target} onChange={e=>{
      const target=e.target.value as Target;edit({...newEntry(target,entry.id)});
     }}>{targets.map(t=><option key={t} value={t}>{t==="custom"?"Външна връзка":t==="internal"?"Вътрешна страница":targetLabel(t,"bg")}</option>)}</select></label>
     <label>Надпис · {localeNames[locale]}<input maxLength={60} value={entry.labels[locale]} onChange={e=>edit({labels:{...entry.labels,[locale]:e.target.value}})}/></label>
     {entry.target==="internal"&&<label>Път в сайта<input value={entry.url} placeholder="/nova-stranica" maxLength={200} onChange={e=>edit({url:e.target.value})}/><small>Без езиков префикс. Използвайте малки латински букви, цифри и тирета.</small></label>}
     {entry.target==="custom"&&<label>Адрес<input value={entry.url} placeholder="https://..." maxLength={500} onChange={e=>edit({url:e.target.value})}/><small>Поддържат се HTTPS, имейл и телефон.</small></label>}
     {zone==="header"&&(entry.target==="rentals"||entry.target==="sales")&&<p>Падащите категории се показват автоматично от каталога.</p>}
     <button className={styles.remove} disabled={list.length<=1} onClick={()=>remove(entry.id)}>Премахни от менюто</button>
    </>}
    <div className={styles.actions}>
     <button onClick={()=>{setContent(defaultNavigation());setSelected("");setMessage("Началната подредба е заредена в редактора.");}}>Върни началната подредба</button>
     <button disabled={pending||!record.published} onClick={()=>{if(record.published){setContent(record.published);setSelected("");setMessage("Публикуваната версия е заредена в редактора.");}}}>Върни публикуваната</button>
    </div>
   </section>
  </div>
  <p>Промените се виждат публично след публикуване. Правните връзки и служебният достъп остават в долната лента.</p>
 </div>;
}
