"use client";
import {confirmAction} from "@/lib/admin/confirm-action";
import {Suspense,useEffect,useState} from "react";
import {SectionTabs} from "./section-tabs";
import {usePathname,useRouter} from "next/navigation";
import {readWindows,clearWindows,removeWindow,restoreLocal,setPendingWindow,type WindowRecord} from "@/lib/admin/window-session";
import ui from "./window-dock.module.css";
import {findWindowTrigger} from "@/lib/admin/window-identity";

const sections:[string,string,string][]=[
 ["/admin/workspace/rental-requests","Запитвания за наем","M4 5h16v13H4z M4 13h5l2 3h2l2-3h5"],
 ["/admin/workspace/client-quotes","Клиентски оферти","M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7"],
 ["/admin/workspace/services","Сервиз","M5 19l9-9 M13 5l3-2 4 4-2 3-4 1-3-3z"],
 ["/admin/workspace/availability","Наличност и календар","M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5"],
 ["/admin/workspace/customers","Клиенти","M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2"],
 ["/admin/staff","Служители","M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2"],
 ["/admin/workspace/machines","Машини","M3 17h18 M5 17v-6h10l4 4v2 M8 11V6h6v5"]
];
function section(path:string){
 const found=sections.find(([prefix])=>path===prefix||path.startsWith(prefix+"/"));
 return found??[path,"Администрация","M4 5h16v14H4z M8 9h8 M8 13h8"];
}
export function WindowDock(){
 const router=useRouter(),path=usePathname();
 const [rows,setRows]=useState<WindowRecord[]>([]);
 const [restoreError,setRestoreError]=useState("");
 const [openDialogs,setOpenDialogs]=useState<{node:HTMLDialogElement;title:string;focused:boolean;requestId?:string}[]>([]);
 useEffect(()=>{
  let frame=0;
  const scan=()=>{
   frame=0;
   const next=[...document.querySelectorAll<HTMLDialogElement>("dialog.admin-floating[open]")]
    .filter(node=>getComputedStyle(node).display!=="none" && node.getClientRects().length>0)
    .map(node=>({node,requestId:node.dataset.rentalWindowId,title:node.querySelector(".admin-floating-toolbar span")?.textContent?.trim()||node.getAttribute("aria-label")||"Window",
      focused:node.contains(document.activeElement)}));
   setOpenDialogs(prev=>prev.length===next.length&&prev.every((x,i)=>x.node===next[i].node&&x.title===next[i].title&&x.requestId===next[i].requestId&&x.focused===next[i].focused)?prev:next);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(scan);};
  const observer=new MutationObserver(schedule);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["open","style","class"]});
  document.addEventListener("focusin",schedule);
  window.addEventListener("resize",schedule);
  schedule();
  return()=>{observer.disconnect();document.removeEventListener("focusin",schedule);window.removeEventListener("resize",schedule);if(frame)cancelAnimationFrame(frame);};
 },[]);
 function focusWindow(node:HTMLDialogElement){
  if(!node.isConnected)return;
  node.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));
  const target=node.querySelector<HTMLElement>(".admin-floating-toolbar button");
  if(target)target.focus({preventScroll:true});
  else {node.tabIndex=-1;node.focus({preventScroll:true});}
 }
 useEffect(()=>{
  const update=()=>setRows(readWindows());
  update();window.addEventListener("admin-windows-changed",update);
  return()=>window.removeEventListener("admin-windows-changed",update);
 },[]);
 useEffect(()=>{if(path?.startsWith("/admin/login")||path?.startsWith("/admin/denied")){
  clearWindows();setPendingWindow(null);
 }},[path]);
 // admin-taskbar-navigation-v1
 useEffect(()=>{
  const park=()=>{
   document.querySelectorAll<HTMLDialogElement>("dialog.admin-floating[open]").forEach(node=>{
    if(getComputedStyle(node).display==="none"||!node.getClientRects().length)return;
    const button=node.querySelector<HTMLButtonElement>(".admin-floating-toolbar button:first-of-type");
    button?.click();
   });
  };
  const navigate=(event:MouseEvent)=>{
   if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const target=event.target;
   const link=target instanceof Element?target.closest<HTMLAnchorElement>("a[href]"):null;
   if(!link||link.target==="_blank"||link.hasAttribute("download"))return;
   const url=new URL(link.href,location.href);
   if(url.origin!==location.origin||!url.pathname.startsWith("/admin")||
      url.pathname.startsWith("/admin/login")||url.pathname.startsWith("/admin/denied"))return;
   if(url.pathname+url.search!==location.pathname+location.search)park();
  };
  document.addEventListener("click",navigate,true);
  window.addEventListener("popstate",park,true);
  return()=>{
   document.removeEventListener("click",navigate,true);
   window.removeEventListener("popstate",park,true);
  };
 },[]);
 function restore(row:WindowRecord){
  if(restoreLocal(row.id))return;
  const origin=new URL(row.url,location.origin);
  if(row.requestId&&row.kind&&origin.pathname==="/admin/workspace/rental-requests"){
   window.dispatchEvent(new CustomEvent("admin-restore-rental-window",{detail:row}));
   return;
  }
  if(!row.windowKey){setRestoreError("Този стар прозорец няма идентификатор за възстановяване.");return;}
  setRestoreError("");
  setPendingWindow(row);
  if(location.pathname+location.search!==row.url)router.push(row.url);
  let attempts=0;
  const timer=window.setInterval(()=>{
   if(++attempts>60){clearInterval(timer);setPendingWindow(null);setRestoreError("Прозорецът вече не е достъпен с текущите права.");return;}
   if(location.pathname+location.search!==row.url)return;
   const button=findWindowTrigger(document,row.windowKey!);
   if(button){clearInterval(timer);button.focus();button.click();}
  },150);
 }

 if(path&&/^\/admin\/(?:login|mfa|denied|password|activate)(?:\/|$)/.test(path))return null;
 return <aside aria-label="Минимизирани прозорци" className={ui.dock}>
  <Suspense fallback={null}><SectionTabs minimized={rows} onRestore={restore}/></Suspense>
  {restoreError&&<span role="alert">{restoreError}</span>}
  <strong className={ui.label}>Прозорци</strong>
  <div className={ui.items}>
   {openDialogs.map(({node,title,focused},index)=><div key={"open-"+index} className={ui.item} data-active={focused} data-window-switcher="true">
    <button type="button" className={ui.open} onClick={()=>focusWindow(node)} aria-pressed={focused} title={title}>
     <span><small>{section(path??"")[1]} · {focused?"Активен":"Отворен"}</small><b>{title}</b></span>
    </button>
   </div>)}
   {rows.filter((row,index)=>{
    if(!row.requestId)return true;
    return !openDialogs.some(w=>w.requestId===row.requestId)&&!rows.slice(index+1).some(w=>w.requestId===row.requestId);
   }).map(row=>{
   const [,label,icon]=section(row.url.split("?")[0]);
   const active=false; // Stored records are minimized even when their page is active.
   return <div key={row.id} className={ui.item} data-active={active}>
    <button type="button" className={ui.open} onClick={()=>restore(row)} title={label+" · "+row.title}>
     <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icon}/></svg>
     <span><small>{label} · Минимизиран</small><b>{row.title}</b></span>
    </button>
    <button type="button" className={ui.close} aria-label={"Премахни "+row.title} title="Премахни черновата"
     onClick={async ()=>{if(await confirmAction("Да премахнем ли незапазената чернова?"))removeWindow(row.id);}}>×</button>
   </div>;
  })}</div>
 </aside>;
}
