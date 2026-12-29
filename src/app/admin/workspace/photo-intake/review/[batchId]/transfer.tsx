"use client";
import {useState} from "react";
import Link from "next/link";
import ui from "../../polish.module.css";

export function ProposalTransfer({batchId,count,machineId}:{batchId:string;count:number;machineId:string}){
 const slots=Array.from({length:count},(_,i)=>i+1);
 const [selected,setSelected]=useState<number[]>(slots),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[done,setDone]=useState(false);
 const url=(slot:number)=>`/api/admin/photo-intake?batch=${batchId}&slot=${slot}`;
 async function transfer(){
  if(busy||!selected.length)return;
  setBusy(true);
  try{
   const assets:{slot:number;id:string}[]=[];
   for(const slot of selected){
    setMessage(`Прехвърляне на снимка ${slot}…`);
    const original=await fetch(url(slot),{cache:"no-store"});
    if(!original.ok)throw Error("Оригиналът не е достъпен.");
    const blob=await original.blob();
    const ext=blob.type==="image/png"?"png":blob.type==="image/webp"?"webp":"jpg";
    const form=new FormData();
    form.set("file",new File([blob],`proposal-${batchId}-${slot}.${ext}`,{type:blob.type}));
    form.set("entityType","machine");form.set("entityId",machineId);
    const response=await fetch("/api/admin/media/upload",{method:"POST",body:form});
    const result=await response.json();
    if(!response.ok||!["awaiting_review","reused"].includes(result.status)||typeof result.assetId!=="string")
     throw Error("Прехвърлянето не завърши. Проверете галерията преди повторен опит.");
    assets.push({slot,id:result.assetId});
   }
   const response=await fetch("/api/admin/photo-intake/complete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({batchId,machineId,assets})});
   if(!response.ok)throw Error("Снимките са прехвърлени, но предложението не е приключено. Проверете галерията.");
   setDone(true);setMessage("Предложението е одобрено и снимките са добавени към черновата.");
  }catch(e){setMessage(e instanceof Error?e.message:"Възникна грешка.");}
  finally{setBusy(false);}
 }
 return <><p>Изберете снимките за добавяне. Съществуващите снимки се запазват.</p>
 <div className={ui.previews}>{slots.map(slot=><label key={slot}>
 {/* Private originals are served through the authorized preview endpoint. */}
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src={url(slot)+"&preview=1"} alt={`Снимка ${slot}`}/>
 <span><input type="checkbox" checked={selected.includes(slot)} disabled={busy||done} onChange={()=>setSelected(old=>old.includes(slot)?old.filter(n=>n!==slot):[...old,slot].sort((a,b)=>a-b))}/> Снимка {slot}</span>
 </label>)}</div>
 <div className={ui.actions}><button className={ui.primary} disabled={busy||done||!selected.length} onClick={transfer}>Одобри и добави към черновата</button>
 <Link className={ui.secondary} href={`/admin/workspace/machines/${machineId}?tab=gallery`}>Отвори галерията</Link></div>
 {message&&<p role="status">{message}</p>}
 <p>Публикуването се извършва отделно от упълномощен служител.</p></>;
}
