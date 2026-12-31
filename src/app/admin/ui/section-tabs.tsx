"use client";
import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import {ADMIN_NAV_GROUPS} from "@/lib/admin/phase07-navigation";
import ui from "./section-tabs.module.css";
import type {WindowRecord} from "@/lib/admin/window-session";
import {clampPopupLeft} from "@/lib/admin/window-identity";

type Tab={base:string;label:string;url:string};
const key="staiger-admin-section-tabs-v1";
const extra=[{label:"Запитвания за наем",href:"/admin/workspace/rental-requests",group:"Оперативни запитвания"},
 {label:"Сервизни заявки",href:"/admin/workspace/services/requests",group:"Оперативни запитвания"},
 {label:"Нова машина",href:"/admin/workspace/machines/new",group:"Машини"}];
const entries=[...ADMIN_NAV_GROUPS.flatMap(g=>g.items.map(i=>({...i,group:g.label}))),...extra].sort((a,b)=>b.href.length-a.href.length);
function entryFor(path:string){
 return entries.find(e=>path===e.href||(e.href!=="/admin"&&path.startsWith(e.href+"/")));
}
function describe(path:string,query:string,dossierTitle?:string):Tab{
 const entry=entryFor(path),base=entry?.href??path,label=entry?.label??"Администрация";
 const params=new URLSearchParams(query);
 const dossier=/^\/admin\/workspace\/machines\/[^/]+$/.test(path)&&!path.endsWith("/new");
 const safe=new URLSearchParams();
 for(const name of ["tab","page","q","offer","status","layout","size","returnTo","scope","listing","date"]){
  const value=params.get(name);
  if(value&&value.length<=1500&&(name!=="returnTo"||(value.startsWith("/admin/workspace/machines?")&&!value.includes("\\"))))safe.set(name,value);
 }
 const title=dossierTitle;
 return {base:dossier?path:base,label:dossier?(title||"Машинно досие"):label,url:path+(safe.size?"?"+safe.toString():"")};
}
function allowed(url:string){return /^\/admin(?:\/|\?|$)/.test(url)&&!url.includes("\\")&&!url.startsWith("/admin/login")&&!url.startsWith("/admin/mfa")&&!url.startsWith("/admin/denied");}
function read():Tab[]{try{const v:unknown=JSON.parse(sessionStorage.getItem(key)??"[]");return Array.isArray(v)?v.filter((t):t is Tab=>t&&typeof t.base==="string"&&typeof t.label==="string"&&typeof t.url==="string"&&allowed(t.url)):[];}catch{return [];}}
function save(t:Tab[]){try{sessionStorage.setItem(key,JSON.stringify(t));}catch{}}
function groupOf(t:Tab){return entryFor(t.base)?.group??"Администрация";}

export function SectionTabs({minimized,onRestore}:{minimized:WindowRecord[];onRestore:(row:WindowRecord)=>void}){
 const path=usePathname(),query=useSearchParams().toString(),router=useRouter();
 const [tabs,setTabs]=useState<Tab[]>([]);
 const [searchOpen,setSearchOpen]=useState(false),[queryText,setQueryText]=useState("");
 const searchBox=useRef<HTMLDivElement>(null);
 const [dossierTitle,setDossierTitle]=useState("");
 const [hover,setHover]=useState(""),[pinned,setPinned]=useState("");
 const [position,setPosition]=useState({left:8,bottom:60});
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const popup=useRef<HTMLDivElement>(null);
 const buttons=useRef(new Map<string,HTMLButtonElement>());
 useEffect(()=>{
  const id=window.setTimeout(()=>{
   if(!path||!allowed(path)){try{sessionStorage.removeItem(key);}catch{}setTabs([]);return;}
   const title=document.querySelector<HTMLElement>("[data-dossier-window-label]")?.dataset.dossierWindowLabel??"";
   setDossierTitle(title);
   const current=describe(path,query,title),previous=read();
   // Keep the most recently visited section last, even when revisiting an existing tab.
   const next=[...previous.filter(t=>t.base!==current.base),current];
   save(next);setTabs(next);setHover("");setPinned("");setSearchOpen(false);setQueryText("");
  },0);
  return()=>window.clearTimeout(id);
 },[path,query]);
 useEffect(()=>{
  if(!path||!/^\/admin\/workspace\/machines\/[^/]+$/.test(path)||path.endsWith("/new"))return;
  let frame=0,last="";
  const sync=()=>{
   frame=0;
   const node=document.querySelector<HTMLElement>("[data-dossier-window-label]");
   if(!node||!path.endsWith("/"+node.dataset.dossierMachineId)||!node.dataset.dossierWindowLabel)return;
   const title=node.dataset.dossierWindowLabel;
   if(title===last)return;
   last=title;setDossierTitle(title);
   const previous=read(),current=describe(path,query,title);
   const next=previous.map(t=>t.base===path?current:t);
   save(next);setTabs(next);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(sync);};
  const observer=new MutationObserver(schedule);
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-dossier-window-label","data-dossier-machine-id"]});
  schedule();
  return()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame);};
 },[path,query]);
 useEffect(()=>{
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!searchBox.current?.contains(e.target))setSearchOpen(false);
   if(e.target instanceof Node&&!popup.current?.contains(e.target)&&![...buttons.current.values()].some(b=>b.contains(e.target as Node))){setPinned("");setHover("");}};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){setPinned("");setHover("");setSearchOpen(false);}};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);if(timer.current)clearTimeout(timer.current);};
 },[]);
 useLayoutEffect(()=>{
  const group=pinned||hover;if(!group)return;
  const measure=()=>{
   const anchor=buttons.current.get(group)?.getBoundingClientRect(),width=popup.current?.getBoundingClientRect().width;
   if(anchor&&width)setPosition({left:clampPopupLeft(anchor.left,width,window.innerWidth),bottom:Math.max(8,window.innerHeight-anchor.top+5)});
  };
  measure();window.addEventListener("resize",measure);window.addEventListener("scroll",measure,true);
  return()=>{window.removeEventListener("resize",measure);window.removeEventListener("scroll",measure,true);};
 },[pinned,hover]);
 if(!path||!allowed(path))return null;
 const current=describe(path,query,dossierTitle),active=groupOf(current);
 const shown=tabs.some(t=>t.base===current.base)?tabs.map(t=>t.base===current.base?current:t):[...tabs,current];
 const groups=[...new Set(shown.map(groupOf))],open=pinned||hover;
 function place(group:string){
  const rect=buttons.current.get(group)?.getBoundingClientRect();if(!rect)return;
  setPosition({left:clampPopupLeft(rect.left,popup.current?.getBoundingClientRect().width??0,window.innerWidth),bottom:Math.max(50,window.innerHeight-rect.top+5)});
 }
 function enter(group:string){if(timer.current)clearTimeout(timer.current);if(!pinned){place(group);setHover(group);}}
 function leave(){if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setHover(""),180);}
 function closeTab(base:string){
  const next=shown.filter(t=>t.base!==base);save(next);setTabs(next);setHover("");setPinned("");setSearchOpen(false);setQueryText("");
  if(base===current.base){const target=next[next.length-1]?.url??"/admin";router.replace(target);}
 }
 return <>
  {shown.length+minimized.length>=5&&<div ref={searchBox} className={ui.searchWrap}>
   <button type="button" className={ui.group} aria-expanded={searchOpen} onClick={()=>{setSearchOpen(v=>!v);setQueryText("");setPinned("");setHover("");}}>Търси прозорец</button>
   {searchOpen&&<div className={ui.searchPanel}>
    <label>Търси по име<input autoFocus type="search" value={queryText} onChange={e=>setQueryText(e.target.value)} placeholder="Име на секция или досие"/></label>
    <div className={ui.searchResults}>
     {shown.filter(t=>(t.label+" "+groupOf(t)).toLocaleLowerCase("bg").includes(queryText.trim().toLocaleLowerCase("bg"))).map(t=>
      <button key={t.base} type="button" className={ui.go} aria-current={t.base===current.base?"page":undefined} onClick={()=>{setSearchOpen(false);if(t.base!==current.base)router.push(t.url);}}>{t.label} <small>{t.base===current.base?"Активна секция":"Отворена секция"}</small></button>)}
     {minimized.filter(w=>w.title.toLocaleLowerCase("bg").includes(queryText.trim().toLocaleLowerCase("bg"))).map(w=>
      <button key={w.id} type="button" className={ui.go} onClick={()=>{setSearchOpen(false);onRestore(w);}}>{w.title} <small>Минимизиран прозорец</small></button>)}
     {!shown.some(t=>(t.label+" "+groupOf(t)).toLocaleLowerCase("bg").includes(queryText.trim().toLocaleLowerCase("bg")))&&!minimized.some(w=>w.title.toLocaleLowerCase("bg").includes(queryText.trim().toLocaleLowerCase("bg")))&&<p role="status">Няма намерени прозорци.</p>}
    </div>
   </div>}
  </div>}
  <nav className={ui.tabs} aria-label="Административни секции">
   {groups.map(group=><button key={group} ref={node=>{if(node)buttons.current.set(group,node);else buttons.current.delete(group);}}
    type="button" className={ui.group} data-current={group===active} aria-label={group===active ? group+" · "+current.label : group} title={group===active ? current.label : group} aria-expanded={open===group}
    onPointerEnter={e=>{if(e.pointerType==="mouse")enter(group);}} onPointerLeave={leave}
    onClick={()=>{place(group);setHover("");setPinned(p=>p===group?"":group);}}>
    <span className={ui.dot} aria-hidden="true"/><span className={ui.groupName}>{group===active && (current.base==="/admin/workspace/availability" || current.base!==entryFor(path)?.href) ? current.label : group}</span><span aria-hidden="true">⌃</span>
   </button>)}
  </nav>
  {open&&groups.includes(open)&&createPortal(<div ref={popup} className={ui.popup} style={{left:position.left,bottom:position.bottom}}
   onPointerEnter={()=>{if(timer.current)clearTimeout(timer.current);}} onPointerLeave={leave}>
   <strong>{open}</strong>
   {shown.filter(t=>groupOf(t)===open).map(t=><div key={t.base} className={ui.row} data-current={t.base===current.base}>
    <button type="button" className={ui.go} title={t.label} aria-current={t.base===current.base?"page":undefined}
     onClick={()=>{setHover("");setPinned("");if(t.base!==current.base&&allowed(t.url))router.push(t.url);}}>{t.label}</button>
    <button type="button" className={ui.close} aria-label={"Затвори "+t.label} onClick={()=>closeTab(t.base)}>×</button>
   </div>)}
  </div>,document.body)}
 </>;
}
