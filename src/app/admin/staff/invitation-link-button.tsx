"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {useState,useRef} from "react";
import {generateInvitationLink} from "./invitation-link-action";
import styles from "../admin.module.css";

export function InvitationLinkButton({id,email}:{id:string;email:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [url,setUrl]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const generation=useRef(0);
 async function generate(){
  const current=++generation.current;
  setBusy(true);setMessage("");setUrl("");
  try{
   const result=await generateInvitationLink(id);
   if(current!==generation.current)return;
   if(result.url)setUrl(result.url);
   else setMessage(result.error??"Неуспешно генериране.");
  }catch{if(current===generation.current)setMessage("Връзката е недостъпна.");}
  finally{if(current===generation.current)setBusy(false);}
 }
 function close(){generation.current++;setUrl("");setMessage("");setBusy(false);}
 async function copy(){
  try{await navigator.clipboard.writeText(url);setMessage("Връзката е копирана.");}
  catch{setMessage("Маркирайте и копирайте връзката от полето.");}
 }
 return <>
  <button data-admin-window-trigger={`staff-invitation-link:${id}`} type="button" className={styles.secondary} onClick={()=>openFloatingDialog(dialog.current)}>Еднократна връзка</button>
  <dialog data-admin-window-id={`staff-invitation-link:${id}`} data-admin-window-scroll="true" ref={dialog} className={styles.dialog} onClose={close}>
   <div className="admin-window-content admin-window-form-content">
   <h2>Лична връзка за активиране</h2><p>{email}</p>
   <p>Изпратете връзката лично на получателя. Тя дава достъп до активиране на профила. При изтекъл линк генерирайте нов.</p>
   {!url&&<button type="button" className={styles.button} disabled={busy} onClick={generate}>{busy?"Генериране…":"Генерирай връзка"}</button>}
   {url&&<><label className={styles.field}>Връзка<input readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label>
    <button type="button" className={styles.button} onClick={copy}>Копирай връзката</button></>}
   {message&&<p role="status">{message}</p>}
   <button type="button" className={styles.secondary} onClick={()=>dialog.current?.close()}>Затвори</button>
    </div>
  </dialog>
 </>;
}
