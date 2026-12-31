"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {rentalReference,type RentalRequest} from "@/lib/rental-requests/model";
import {asReplyLanguage} from "@/lib/customer-reply-language";
import {RentalReply,type RentalReplyDraft} from "./reply";
import {loadRentalWindow} from "./load-rental-window";
import type {Delivery} from "./delivery-action";
import ui from "./request-row-windows.module.css";
import actions from "./requests.module.css";

export type RequestRow={id:string;number:number;status:string;listing_id:string;listing_code:string;model:string;payload:RentalRequest};
const day=(v:string)=>v?.split("-").reverse().join(".")||"—";
export function RequestRowWindows({row,status,hostCommand,canReply,canManage}:{row:RequestRow;status:string;canReply:boolean;canManage:boolean;hostCommand?:{kind:"preview"|"reply";token:number}}){
 const preview=useRef<HTMLDialogElement>(null),previewButton=useRef<HTMLButtonElement>(null),replyHost=useRef<HTMLDivElement>(null);
 const [loaded,setLoaded]=useState(false),[draft,setDraft]=useState<RentalReplyDraft|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[history,setHistory]=useState<Delivery[]>([]);
 const [autoOpen,setAutoOpen]=useState(false);
 const number=rentalReference(row.number),p=row.payload;
 useEffect(()=>{
  if(!hostCommand)return;
  if(hostCommand.kind==="preview")previewButton.current?.click();
  else replyHost.current?.querySelector<HTMLButtonElement>("button")?.click();
 },[hostCommand]);
 async function load(openReply:boolean){
  if(loaded&&openReply){
   const b=replyHost.current?.querySelector<HTMLButtonElement>("button");
   b?.focus();b?.click();return;
  }
  setBusy(true);setError("");
  try{
   const result=await loadRentalWindow(row.id);
   if(!result.ok){setError("Черновата или историята не са достъпни. Опитайте отново.");return;}
   setDraft(result.draft);setHistory(result.history);setLoaded(true);
   if(openReply)setAutoOpen(true);
  }catch{setError("Данните не са достъпни. Опитайте отново.");}
  finally{setBusy(false);}
 }
 function showPreview(){
  previewButton.current?.focus({preventScroll:true});
  openFloatingDialog(preview.current);
  void load(false);
 }
 return <div className={ui.actions+(hostCommand?" "+ui.hosted:"")}>
  <button data-admin-window-trigger={`rental-preview:${row.id}`} ref={previewButton} type="button" className={actions.secondary} onClick={showPreview}>Преглед</button>
  <div ref={replyHost} className={ui.host}>
   {canReply&&loaded&&row.status==="new"?<RentalReply listMode autoOpen={autoOpen} id={row.id} listingId={row.listing_id}
    number={number} name={p.name} code={row.listing_code} requestedStart={p.start} requestedEnd={p.end}
    email={p.email} phone={p.phone} replyLanguage={asReplyLanguage(p.locale)} draft={draft}/>:
    canReply&&row.status==="new"&&<button type="button" className={actions.primary} disabled={busy} onClick={()=>void load(true)}>Отговор</button>}
  </div>
  <dialog data-admin-window-id={`rental-preview:${row.id}`} data-rental-window-id={row.id} data-rental-window-kind="preview" data-admin-window-scroll="true" ref={preview} aria-label={number+" · "+p.name} className={ui.preview}>
   <div className={ui.body+" admin-window-content"}>
    <p className={ui.eyebrow}>Запитване за наем · {number}</p>
    <h2>{p.name}</h2><p>{row.model} · {row.listing_code}</p>
    <dl className={ui.facts}>
     <div><dt>Желан период</dt><dd>{day(p.start)} – {day(p.end)}</dd></div>
     <div><dt>Контакт</dt><dd>{[p.phone,p.email].filter(Boolean).join(" · ")||"—"}</dd></div>
     <div><dt>Място</dt><dd>{[p.country,p.city,p.address].filter(Boolean).join(", ")||"—"}</dd></div>
    </dl>
    <div className={ui.actions}>
     <Link className={actions.secondary} href={"/admin/workspace/availability?listing="+encodeURIComponent(row.listing_id)+"&date="+encodeURIComponent(p.start)} target="_blank" rel="noopener noreferrer">Календар ↗</Link>
     {canReply&&row.status==="new"&&<button type="button" className={actions.primary} disabled={busy} onClick={()=>void load(true)}>Отговор до клиента</button>}
     {canManage&&<Link className={actions.secondary} href={"/admin/workspace/rental-requests?id="+row.id+"&status="+status}>Подготви оферта</Link>}
    </div>
    <details><summary>Допълнителни данни</summary>
     <p>Език · {p.locale}</p><p>{[p.transport?"Транспорт":"",p.operator?"Оператор":""].filter(Boolean).join(" · ")||"Без допълнителни услуги"}</p>
     {p.notes&&<p className={ui.message}>{p.notes}</p>}
    </details>
    {loaded&&history.length>0&&<details><summary>Изпратени отговори ({history.length})</summary>
     {history.map(h=><details key={h.id}><summary>{h.channel} · {new Date(h.confirmed_at).toLocaleString("bg-BG",{timeZone:"Europe/Sofia"})}</summary>
      <strong>{h.snapshot.subject}</strong><p className={ui.message}>{h.snapshot.message}</p><small>Служител · {h.confirmed_by}</small>
     </details>)}
    </details>}
    {error&&<div role="alert"><p>{error}</p>
     <button type="button" className={actions.secondary} disabled={busy} onClick={()=>void load(false)}>Опитай отново</button>
    </div>}
   </div>
  </dialog>
  {error&&<span role="alert" className={ui.error}>{error}</span>}
 </div>;
}
