"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {usePathname,useRouter,useSearchParams} from "next/navigation";
import {ADMIN_NAV_GROUPS} from "@/lib/admin/phase07-navigation";
import ui from "./section-tabs.module.css";

type Tab={base:string;label:string;url:string};
const key="staiger-admin-section-tabs-v1";
const extra=[{label:"Запитвания за наем",href:"/admin/workspace/rental-requests",group:"Оперативни запитвания"},
 {label:"Сервизни заявки",href:"/admin/workspace/services/requests",group:"Оперативни запитвания"},
 {label:"Нова машина",href:"/admin/workspace/machines/new",group:"Машини"}];
const entries=[...ADMIN_NAV_GROUPS.flatMap(g=>g.items.map(i=>({...i,group:g.label}))),...extra].sort((a,b)=>b.href.length-a.href.length);
function entryFor(path:string){
 return entries.find(e=>path===e.href||(e.href!=="/admin"&&path.startsWith(e.href+"/")));
}
function describe(path:string,query:string):Tab{
 const entry=entryFor(path),base=entry?.href??path,label=entry?.label??"Администрация";
 const params=new URLSearchParams(query),tab=params.get("tab");
 const names:Record<string,string>={gallery:"Галерия",overview:"Общ преглед",sale:"Продажба",rental:"Наем",specifications:"Характеристики",documents:"Документи",history:"История",translations:"Преводи"};
 const detail=path.startsWith("/admin/workspace/machines/")&&base!=="/admin/workspace/machines/new"&&tab&&names[tab];
 const safe=new URLSearchParams();
 for(const name of ["tab","page","q","offer","status","layout","size"]){const value=params.get(name);if(value&&value.length<=100)safe.set(name,value);}
 return {base,label:detail?label+" · "+detail:label,url:path+(safe.size?"?"+safe.toString():"")};
}
function allowed(url:string){return /^\/admin(?:\/|\?|$)/.test(url)&&!url.includes("\\")&&!url.startsWith("/admin/login")&&!url.startsWith("/admin/mfa")&&!url.startsWith("/admin/denied");}
function read():Tab[]{try{const v:unknown=JSON.parse(sessionStorage.getItem(key)??"[]");return Array.isArray(v)?v.filter((t):t is Tab=>t&&typeof t.base==="string"&&typeof t.label==="string"&&typeof t.url==="string"&&allowed(t.url)):[];}catch{return [];}}
function save(t:Tab[]){try{sessionStorage.setItem(key,JSON.stringify(t));}catch{}}
function groupOf(t:Tab){return entryFor(t.base)?.group??"Администрация";}

export function SectionTabs(){
 const path=usePathname(),query=useSearchParams().toString(),router=useRouter();
 const [tabs,setTabs]=useState<Tab[]>([]);
 const [hover,setHover]=useState(""),[pinned,setPinned]=useState("");
 const [position,setPosition]=useState({left:8,bottom:60});
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const popup=useRef<HTMLDivElement>(null);
 const buttons=useRef(new Map<string,HTMLButtonElement>());
 useEffect(()=>{
  const id=window.setTimeout(()=>{
   if(!path||!allowed(path)){try{sessionStorage.removeItem(key);}catch{}setTabs([]);return;}
   const current=describe(path,query),previous=read();
   const next=previous.some(t=>t.base===current.base)?previous.map(t=>t.base===current.base?current:t):[...previous,current];
   save(next);setTabs(next);setHover("");setPinned("");
  },0);
  return()=>window.clearTimeout(id);
 },[path,query]);
 useEffect(()=>{
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!popup.current?.contains(e.target)&&![...buttons.current.values()].some(b=>b.contains(e.target as Node))){setPinned("");setHover("");}};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){setPinned("");setHover("");}};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);if(timer.current)clearTimeout(timer.current);};
 },[]);
 if(!path||!allowed(path))return null;
 const current=describe(path,query),active=groupOf(current);
 const shown=tabs.some(t=>t.base===current.base)?tabs.map(t=>t.base===current.base?current:t):[...tabs,current];
 const groups=[...new Set(shown.map(groupOf))],open=pinned||hover;
 function place(group:string){
  const rect=buttons.current.get(group)?.getBoundingClientRect();if(!rect)return;
  setPosition({left:Math.max(8,Math.min(rect.left,window.innerWidth-268)),bottom:Math.max(50,window.innerHeight-rect.top+5)});
 }
 function enter(group:string){if(timer.current)clearTimeout(timer.current);if(!pinned){place(group);setHover(group);}}
 function leave(){if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setHover(""),180);}
 function closeTab(base:string){
  const next=shown.filter(t=>t.base!==base);save(next);setTabs(next);setHover("");setPinned("");
  if(base===current.base){const target=next[next.length-1]?.url??"/admin";router.push(target);}
 }
 return <>
  <nav className={ui.tabs} aria-label="Административни секции">
   {groups.map(group=><button key={group} ref={node=>{if(node)buttons.current.set(group,node);else buttons.current.delete(group);}}
    type="button" className={ui.group} data-current={group===active} aria-expanded={open===group}
    onPointerEnter={e=>{if(e.pointerType==="mouse")enter(group);}} onPointerLeave={leave}
    onClick={()=>{place(group);setHover("");setPinned(p=>p===group?"":group);}}>
    <span className={ui.dot} aria-hidden="true"/>{group}<span aria-hidden="true">⌃</span>
   </button>)}
  </nav>
  {open&&groups.includes(open)&&createPortal(<div ref={popup} className={ui.popup} style={{left:position.left,bottom:position.bottom}}
   onPointerEnter={()=>{if(timer.current)clearTimeout(timer.current);}} onPointerLeave={leave}>
   <strong>{open}</strong>
   {shown.filter(t=>groupOf(t)===open).map(t=><div key={t.base} className={ui.row} data-current={t.base===current.base}>
    <button type="button" className={ui.go} aria-current={t.base===current.base?"page":undefined}
     onClick={()=>{setHover("");setPinned("");if(t.base!==current.base&&allowed(t.url))router.push(t.url);}}>{t.label}</button>
    <button type="button" className={ui.close} aria-label={"Затвори "+t.label} onClick={()=>closeTab(t.base)}>×</button>
   </div>)}
  </div>,document.body)}
 </>;
}
