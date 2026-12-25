"use client";
import {confirmAction} from "@/lib/admin/confirm-action";
import Image from "next/image";
import {useState} from "react";
import {type ShowcaseSlot} from "@/lib/site-content/showcase";
import styles from "../../../admin.module.css";

export type PhotoState={draft:boolean;published:boolean;version:number;can_publish:boolean};
const positions:Record<string,string>={hero:"Основна снимка","0":"Карта 1","1":"Карта 2","2":"Карта 3"};
 const name=(slot:ShowcaseSlot)=>positions[slot.split("-")[1]];
export function ShowcaseManager({initial,canPublish,slots}:{initial:Record<ShowcaseSlot,PhotoState>;canPublish:boolean;slots:ShowcaseSlot[]}) {
 const [states,setStates]=useState(initial);
 const [busy,setBusy]=useState<ShowcaseSlot|null>(null);
 const [message,setMessage]=useState("");
 async function upload(slot:ShowcaseSlot,form:FormData) {
  setBusy(slot);setMessage("");
  form.set("slot",slot);form.set("version",String(states[slot].version));
  try {
   const response=await fetch("/api/admin/site-showcase-photo",{method:"POST",body:form});
   if(!response.ok)throw Error();
   const data=await response.json() as PhotoState;
   setStates(old=>({...old,[slot]:data}));setMessage("Черновата е запазена.");
  } catch {setMessage("Качването не успя. Проверете формата, размера и актуалността на страницата.");}
  finally {setBusy(null);}
 }
 async function update(slot:ShowcaseSlot,action:"publish"|"remove") {
  if(action==="remove"&&!await confirmAction("Да премахнем ли черновата и публикуваната снимка?"))return;
  setBusy(slot);setMessage("");
  try {
   const response=await fetch("/api/admin/site-showcase-photo",{method:"PUT",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({slot,action,version:states[slot].version})});
   if(!response.ok)throw Error();
   const data=await response.json() as PhotoState;
   setStates(old=>({...old,[slot]:data}));setMessage(action==="publish"?"Снимката е публикувана.":"Снимката е премахната от страницата.");
  } catch {setMessage("Промяната не успя. Обновете страницата и опитайте отново.");}
  finally {setBusy(null);}
 }
 return <div>
  {message&&<p role="status">{message}</p>}
  {slots.map(slot=><section className={styles.section} key={slot}>
   <h2>{name(slot)}</h2>
   <p>{states[slot].published?"Има публикувана снимка.":"Няма публикувана снимка."}</p>
   {states[slot].draft&&<div>
    <p>Преглед на черновата</p>
    <Image key={states[slot].version} src={"/api/admin/site-showcase-photo?slot="+slot+"&variant=draft&v="+states[slot].version}
     alt={name(slot)} width={320} height={200} unoptimized style={{objectFit:"contain",maxWidth:"100%"}}/>
   </div>}
   <form action={async form=>upload(slot,form)} className={styles.form}>
    <label className={styles.field}>Снимка (JPG, PNG или WebP, до 8 MB)
     <input type="file" name="file" accept="image/jpeg,image/png,image/webp" required/>
    </label>
    <button className={styles.button} disabled={busy!==null}>Запази чернова</button>
   </form>
   {canPublish&&<div>
    <button className={styles.button} disabled={busy!==null||!states[slot].draft} onClick={()=>void update(slot,"publish")}>Публикувай</button>{" "}
    <button className={styles.secondary} disabled={busy!==null||(!states[slot].draft&&!states[slot].published)} onClick={()=>void update(slot,"remove")}>Премахни</button>
   </div>}
  </section>)}
 </div>;
}
