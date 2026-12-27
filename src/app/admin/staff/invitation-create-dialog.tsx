"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {useRef,useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {STAFF_ROLE_OPTIONS} from "@/lib/admin/staff-display";
import type {StaffRole} from "@/lib/admin/permissions";
import {createInvitationLink} from "./invitation-link-action";
import styles from "../admin.module.css";

export function InvitationCreateDialog({email="",role=""}:{email?:string;role?:StaffRole|""}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [url,setUrl]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const router=useRouter();
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  setBusy(true);setMessage("");
  try{
   const result=await createInvitationLink(data);
   if(result.url){setUrl(result.url);router.refresh();}
   else {setMessage(result.error??"Неуспешно създаване.");router.refresh();}
  }catch{setMessage("Проверете списъка с покани преди повторен опит.");router.refresh();}
  finally{setBusy(false);}
 }
 async function copy(){
  try{await navigator.clipboard.writeText(url);setMessage("Връзката е копирана.");}
  catch{setMessage("Маркирайте и копирайте връзката от полето.");}
 }
 function close(){if(busy)return;setUrl("");setMessage("");}
 return <>
  <button type="button" className={email?styles.secondary:styles.button} onClick={()=>openFloatingDialog(dialog.current)}>{email?"Нова покана":"+ Покани служител"}</button>
  <dialog data-admin-window-scroll="true" ref={dialog} className={styles.dialog} onCancel={e=>{if(busy)e.preventDefault();}} onClose={close}>
   <div className="admin-window-content admin-window-form-content">
   <h2>Покана за служител</h2>
   {url?<><p>Копирайте личната връзка и я изпратете на получателя по Viber или друг доверен канал. Тя се използва еднократно.</p>
    <label className={styles.field}>Връзка<input readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label>
    <button type="button" className={styles.button} onClick={copy}>Копирай връзката</button></>:
    <form className={styles.form} onSubmit={submit}>
     <p>Поканата се създава без изпращане на имейл.</p>
     <label className={styles.field}>Служебен имейл<input name="email" type="email" defaultValue={email} maxLength={254} required/></label>
     <label className={styles.field}>Роля<select name="role" defaultValue={role} required><option value="" disabled>Изберете роля</option>{STAFF_ROLE_OPTIONS.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
     <button className={styles.button} disabled={busy}>{busy?"Създаване…":"Създай еднократна връзка"}</button>
    </form>}
   {message&&<p role="status">{message}</p>}
   <button type="button" className={styles.secondary} disabled={busy} onClick={()=>dialog.current?.close()}>Затвори</button>
    </div>
  </dialog>
 </>;
}
