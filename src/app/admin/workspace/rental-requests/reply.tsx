"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {RentalDelivery} from "./rental-delivery";
import {useEffect} from "react";
import {isRestoringWindowFields} from "@/lib/admin/window-session";
import {confirmAction} from "@/lib/admin/confirm-action";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {useActionState,useRef,useState} from "react";
import {saveRentalReply,type ReplyState} from "./reply-action";
import ui from "./reply.module.css";
import {asReplyLanguage,replyLanguageNames,replyLanguages,rentalReplyText,type ReplyLanguage} from "@/lib/customer-reply-language";
export type RentalReplyDraft={proposed_start:string;proposed_end:string;email:string;phone:string;subject:string;message:string;language?:ReplyLanguage};
function whatsappNumber(value:string){
 const n=value.replace(/[\s().-]/g,"");
 if(/^\+[1-9]\d{7,14}$/.test(n))return n.slice(1);
 if(/^00[1-9]\d{7,14}$/.test(n))return n.slice(2);
 if(/^0[1-9]\d{7,8}$/.test(n))return "359"+n.slice(1);
 if(/^359\d{7,9}$/.test(n))return n;
 return "";
}
const displayDay=(v:string)=>v.split("-").reverse().join(".");
const initial:ReplyState={status:"idle",message:""};
export function RentalReply({listMode=false,autoOpen=false,id,listingId,number,name,code,requestedStart,requestedEnd,email:originalEmail,phone:originalPhone,replyLanguage,draft}:{
 listMode?:boolean;autoOpen?:boolean;id:string;listingId:string;number:string;name:string;code:string;requestedStart:string;requestedEnd:string;email:string;phone:string;replyLanguage?:ReplyLanguage;draft:RentalReplyDraft|null
}){
 const dialog=useRef<HTMLDialogElement>(null),body=useRef<HTMLTextAreaElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!autoOpen||!dialog.current)return;
  trigger.current?.focus();
  openFloatingDialog(dialog.current);
  const url=new URL(location.href);
  if(url.searchParams.has("reply")){
   url.searchParams.delete("reply");
   history.replaceState(history.state,"",url);
  }
 },[autoOpen,id]);
 const [state,action,pending]=useActionState(saveRentalReply,initial);
 const [language,setLanguage]=useState<ReplyLanguage>(asReplyLanguage(draft?.language??replyLanguage));
 const [start,setStart]=useState(draft?.proposed_start??""),[end,setEnd]=useState(draft?.proposed_end??"");
 const [email,setEmail]=useState(draft?.email??originalEmail),[phone,setPhone]=useState(draft?.phone??originalPhone);
 const [subject,setSubject]=useState(draft?.subject??rentalReplyText(asReplyLanguage(draft?.language??replyLanguage),name,code,"","").subject);
 const [message,setMessage]=useState(draft?.message??""),[notice,setNotice]=useState("");
 const digits=whatsappNumber(phone),mailOk=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
 const [generatedFor,setGeneratedFor]=useState(draft?.language?draft.proposed_start+"|"+draft.proposed_end+"|"+draft.language:"");
 const current=start+"|"+end+"|"+language;
 const ready=!!start&&!!end&&end>=start&&!!message.trim()&&generatedFor===current;
 async function resetReplyFromDraft(){
  const lang=asReplyLanguage(draft?.language??replyLanguage);
  const from=draft?.proposed_start??"",to=draft?.proposed_end??"";
  setLanguage(lang);setStart(from);setEnd(to);
  setEmail(draft?.email??originalEmail);setPhone(draft?.phone??originalPhone);
  setSubject(draft?.subject??rentalReplyText(lang,name,code,"","").subject);
  setMessage(draft?.message??"");
  setGeneratedFor(draft?.language?from+"|"+to+"|"+draft.language:"");setNotice("");
 }
 function newReply(){
  if(!dialog.current)return;
  // Do not discard an already open or minimized window.
  if(dialog.current.open)return;
  const next=asReplyLanguage(replyLanguage);
  setLanguage(next);setStart("");setEnd("");
  setEmail(originalEmail);setPhone(originalPhone);
  setSubject(rentalReplyText(next,name,code,"","").subject);
  setMessage("");setGeneratedFor("");setNotice("");
  openFloatingDialog(dialog.current);
 }
 async function changeLanguage(next:ReplyLanguage){
  if(isRestoringWindowFields()){setLanguage(next);return;}
  if(next===language)return;
  const [previousStart="",previousEnd="",previousLanguage=""]=generatedFor.split("|");
  const previous=rentalReplyText(asReplyLanguage(previousLanguage||language),name,code,previousStart,previousEnd);
  const defaultSubject=rentalReplyText(language,name,code,"","").subject;
  const editedMessage=!!message.trim()&&(!generatedFor||message!==previous.message);
  const editedSubject=subject!==previous.subject&&subject!==defaultSubject;
  if((editedMessage||editedSubject)&&!await confirmAction("Смяната на езика ще замени редактираната тема и съобщение. Да продължим ли?"))return;
  const validDates=!!start&&!!end&&end>=start;
  const text=rentalReplyText(next,name,code,validDates?start:"",validDates?end:"");
  setLanguage(next);setSubject(text.subject);
  setMessage(validDates?text.message:"");
  setGeneratedFor(validDates?start+"|"+end+"|"+next:"");
  setNotice(validDates?"Текстът е обновен на избрания език.":"Изберете предложените дати, за да се генерира текстът.");
 }
 async function generate(){
  if(!start||!end||end<start)return;
  const text=rentalReplyText(language,name,code,start,end).message;
  if(message&&message!==text&&!await confirmAction("Да заменим ли текущия текст?"))return;
  setMessage(text);setSubject(rentalReplyText(language,name,code,start,end).subject);setGeneratedFor(current);setNotice("");
 }
 async function copy(){
  try{await navigator.clipboard.writeText(message);setNotice("Текстът е копиран.");}
  catch{body.current?.focus();body.current?.select();setNotice("Текстът е маркиран. Натиснете Ctrl+C.");}
 }
 return <>
  <button data-admin-window-trigger={`rental-reply:${id}`} ref={trigger} type="button" className={ui.primary} onClick={listMode?()=>openFloatingDialog(dialog.current):newReply}>{listMode?"Отговор":"Нов отговор"}</button>
  <dialog data-admin-window-id={`rental-reply:${id}`} data-admin-window-scroll="true" data-rental-window-id={id} data-rental-window-kind="reply" onClose={resetReplyFromDraft} ref={dialog} className={ui.dialog} aria-labelledby={"rental-reply-title-"+id}>
   <div className="admin-window-content admin-window-form-content">
   <div className={ui.dialogHead}><h2 id={"rental-reply-title-"+id}>Отговор до клиента · {number}</h2>
    <button type="button" className={ui.secondary} onClick={()=>dialog.current?.close()}>Затвори</button></div>
   <div className={ui.dialogBody}>
   <div className={ui.intro}><p>Желан период · {displayDay(requestedStart)} – {displayDay(requestedEnd)}</p>
   <p>Проверете наличността и предложете потвърдим период. Отговорът не резервира машината.</p>
   </div>
   <a className={ui.link} href={"/admin/workspace/availability?listing="+encodeURIComponent(listingId)+"&date="+encodeURIComponent(start||requestedStart)} target="_blank" rel="noopener noreferrer">Календар на тази машина ↗</a>
   <div className={ui.periodTools}>
    <button type="button" className={ui.secondary} disabled={!requestedStart||!requestedEnd||requestedEnd<requestedStart}
     onClick={()=>{setStart(requestedStart);setEnd(requestedEnd);}}>Използвай желания период</button>
    <small>Попълнете предложените дати или използвайте периода от запитването.</small>
   </div>
   <form id={"rental-reply-form-"+id} action={action} className={ui.form}>
    <input type="hidden" name="id" value={id}/>
    <div className={ui.grid}>
     <label>Език на отговора<select name="language" value={language} onChange={e=>void changeLanguage(asReplyLanguage(e.target.value))}>{replyLanguages.map(code=><option key={code} value={code}>{replyLanguageNames[code]}</option>)}</select></label>
     <label>Предложено начало<BulgarianDateInput name="start" required value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label>Предложен край<BulgarianDateInput name="end" required min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)}/></label>
     <label>Имейл<input type="email" name="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
     <label>Телефон за WhatsApp / Viber<input type="tel" name="phone" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
    </div>
    <div><button type="button" className={ui.secondary} disabled={!start||!end||end<start} onClick={generate}>Генерирай текст</button></div>
    <label>Тема<input name="subject" required maxLength={200} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
    <label>Съобщение<textarea ref={body} name="message" rows={6} required maxLength={4000} value={message} onChange={e=>setMessage(e.target.value)}/></label>
   </form>
   {message&&!ready&&<p>След промяна на периода или езика генерирайте текста отново.</p>}
   {state.status!=="idle"&&<p role="status">{state.message}</p>}
   {notice&&<p role="status">{notice}</p>}
   </div>
   <div className={ui.dialogFooter}>
    <div className={ui.actions}>
     <button type="submit" form={"rental-reply-form-"+id} className={ui.primary} disabled={!ready||pending}>Запази черновата</button>
     <button type="button" className={ui.secondary} disabled={!message.trim()} onClick={copy}>Копирай текста</button>
    </div>
    <div className={ui.actions}>
    {ready&&mailOk&&<a className={ui.secondary} href={"mailto:"+encodeURIComponent(email.trim())+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(message)}>Имейл ↗</a>}
    {ready&&digits&&<><a className={ui.secondary} href={"https://wa.me/"+digits+"?text="+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>
     <a className={ui.secondary} onClick={()=>void copy()} href={"viber://chat?number="+encodeURIComponent("+"+digits)}>Viber</a></>}
   </div>
    <RentalDelivery id={id} hasDraft={!!draft} fields={{start,end,email,phone,subject,message,language}}
     onDeleted={()=>{setMessage("");setGeneratedFor("");setNotice("");}}/>
    <p>За Viber поставете копирания текст в чата. Изпратете съобщението в избраното приложение.</p>
   </div>
    </div>
  </dialog>
 </>;
}
