"use client";
import {useEffect,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {rentalDelivery,type Delivery} from "./delivery-action";
import ui from "./delivery.module.css";

const channels={email:"Имейл",whatsapp:"WhatsApp",viber:"Viber"} as const;
type Channel=keyof typeof channels;
export function RentalDelivery({id,fields,hasDraft,onDeleted}:{id:string;fields:Record<string,string>;hasDraft:boolean;onDeleted:()=>void}){
 const router=useRouter();
 const [rows,setRows]=useState<Delivery[]>([]),[loaded,setLoaded]=useState(false);
 const [mode,setMode]=useState<"confirm"|"delete"|null>(null),[channel,setChannel]=useState<Channel>("email");
 const [notice,setNotice]=useState(""),[view,setView]=useState<string|null>(null);
 const [busy,start]=useTransition();
 useEffect(()=>{
  let live=true;
  void rentalDelivery("read",id).then(r=>{if(live){setRows(r.rows);setLoaded(r.ok);if(!r.ok)setNotice("Историята не е достъпна. Проверете миграцията.");}})
   .catch(()=>{if(live)setNotice("Историята не е достъпна.");});
  return()=>{live=false;};
 },[id]);
 const valid=!!fields.start&&!!fields.end&&fields.end>=fields.start&&!!fields.subject.trim()&&!!fields.message.trim();
 function execute(){
  if(!mode)return;
  const operation=mode;
  start(async()=>{
   try{
    const r=await rentalDelivery(operation==="confirm"?"confirm":"delete-draft",id,{...fields,channel});
    if(!r.ok){setNotice("Действието не е изпълнено. Проверете данните и миграцията.");return;}
    setMode(null);
    if(operation==="confirm"){
     const history=await rentalDelivery("read",id);
     setRows(history.rows);setLoaded(history.ok);
     setNotice(history.ok?"Изпращането е потвърдено.":"Потвърдено е. Опреснете историята.");
    }else{onDeleted();setNotice("Черновата е изтрита.");}
    router.refresh();
   }catch{setNotice("Възникна грешка. Проверете историята преди повторен опит.");}
  });
 }
 return <div className={ui.box}>
  <div className={ui.actions}>
   <button type="button" disabled={!valid||!loaded||busy} onClick={()=>{setMode("confirm");setNotice("");}}>Потвърди изпращането</button>
   {hasDraft&&<button type="button" className={ui.danger} disabled={!loaded||busy} onClick={()=>{setMode("delete");setNotice("");}}>Изтрий черновата</button>}
  </div>
  {mode&&<div className={ui.confirm} role="group" aria-label="Потвърждение">
   {mode==="confirm"?<>
    <strong>Изпратихте ли това съобщение?</strong>
    <p>Потвърдете само след изпращане в избраното приложение.</p>
    <label>Канал <select value={channel} onChange={e=>setChannel(e.target.value as Channel)}>
     {Object.entries(channels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select></label>
   </>:<strong>Да изтрием ли черновата? Изпратените отговори се запазват.</strong>}
   <div className={ui.actions}>
    <button type="button" disabled={busy} onClick={execute}>{mode==="confirm"?"Да, изпратено е":"Изтрий"}</button>
    <button type="button" disabled={busy} onClick={()=>setMode(null)}>Отказ</button>
   </div>
  </div>}
  {notice&&<p role="status">{notice}</p>}
  {rows.length>0&&<details className={ui.history}><summary>Изпратени отговори ({rows.length})</summary>
   {rows.map(r=><div key={r.id} className={ui.record}>
    <button type="button" onClick={()=>setView(view===r.id?null:r.id)}>{channels[r.channel as Channel]??r.channel} · {new Date(r.confirmed_at).toLocaleString("bg-BG",{timeZone:"Europe/Sofia"})} · {view===r.id?"Скрий":"Виж"}</button>
    {view===r.id&&<><small>Потвърдил служител · {r.confirmed_by}</small><strong>{r.snapshot.subject}</strong><p className={ui.message}>{r.snapshot.message}</p>
     <small>{r.snapshot.email} {r.snapshot.phone}</small></>}
   </div>)}
  </details>}
 </div>;
}
