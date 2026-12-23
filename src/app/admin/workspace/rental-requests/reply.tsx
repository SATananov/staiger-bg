"use client";
import {useActionState,useRef,useState} from "react";
import {saveRentalReply,type ReplyState} from "./reply-action";
import ui from "./reply.module.css";
export type RentalReplyDraft={proposed_start:string;proposed_end:string;email:string;phone:string;subject:string;message:string};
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
export function RentalReply({id,listingId,number,name,code,requestedStart,requestedEnd,email:originalEmail,phone:originalPhone,draft}:{
 id:string;listingId:string;number:string;name:string;code:string;requestedStart:string;requestedEnd:string;email:string;phone:string;draft:RentalReplyDraft|null
}){
 const dialog=useRef<HTMLDialogElement>(null),body=useRef<HTMLTextAreaElement>(null);
 const [state,action,pending]=useActionState(saveRentalReply,initial);
 const [start,setStart]=useState(draft?.proposed_start??""),[end,setEnd]=useState(draft?.proposed_end??"");
 const [email,setEmail]=useState(draft?.email??originalEmail),[phone,setPhone]=useState(draft?.phone??originalPhone);
 const [subject,setSubject]=useState(draft?.subject??"Предложение за наем · "+code);
 const [message,setMessage]=useState(draft?.message??""),[notice,setNotice]=useState("");
 const digits=whatsappNumber(phone),mailOk=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
 const [generatedFor,setGeneratedFor]=useState(draft?draft.proposed_start+"|"+draft.proposed_end:"");
 const ready=!!start&&!!end&&end>=start&&!!message.trim()&&generatedFor===start+"|"+end;
 function generate(){
  if(!start||!end||end<start)return;
  const text="Здравейте, "+name+",\n\nМожем да предложим наем на машина "+code+" за периода "+
   displayDay(start)+" – "+displayDay(end)+".\nМоля, потвърдете дали периодът е удобен за Вас.\n\nПоздрави,\nЕкипът на STAIGER BG";
  if(message&&message!==text&&!window.confirm("Да заменим ли текущия текст?"))return;
  setMessage(text);setGeneratedFor(start+"|"+end);setNotice("");
 }
 async function copy(){
  try{await navigator.clipboard.writeText(message);setNotice("Текстът е копиран.");}
  catch{body.current?.focus();body.current?.select();setNotice("Текстът е маркиран. Натиснете Ctrl+C.");}
 }
 return <>
  <button type="button" className={ui.primary} onClick={()=>dialog.current?.showModal()}>Отговор до клиента</button>
  <dialog ref={dialog} className={ui.dialog} aria-labelledby="rental-reply-title">
   <div className={ui.dialogHead}><h2 id="rental-reply-title">Отговор до клиента · {number}</h2>
    <button type="button" className={ui.secondary} onClick={()=>dialog.current?.close()}>Затвори</button></div>
   <p>Желан период · {displayDay(requestedStart)} – {displayDay(requestedEnd)}</p>
   <p>Проверете наличността и предложете потвърдим период. Отговорът не резервира машината.</p>
   <a className={ui.link} href={"/admin/workspace/availability?listing="+encodeURIComponent(listingId)+"&date="+encodeURIComponent(start||requestedStart)} target="_blank" rel="noopener noreferrer">Календар на тази машина ↗</a>
   <form action={action} className={ui.form}>
    <input type="hidden" name="id" value={id}/>
    <div className={ui.grid}>
     <label>Предложено начало<input type="date" name="start" required value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label>Предложен край<input type="date" name="end" required min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)}/></label>
     <label>Имейл<input type="email" name="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
     <label>Телефон за WhatsApp / Viber<input type="tel" name="phone" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
    </div>
    <div><button type="button" className={ui.secondary} disabled={!start||!end||end<start} onClick={generate}>Генерирай текст</button></div>
    <label>Тема<input name="subject" required maxLength={200} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
    <label>Съобщение<textarea ref={body} name="message" rows={6} required maxLength={4000} value={message} onChange={e=>setMessage(e.target.value)}/></label>
    <div className={ui.actions}><button type="submit" className={ui.primary} disabled={!ready||pending}>Запази черновата</button>
     <button type="button" className={ui.secondary} disabled={!message.trim()} onClick={copy}>Копирай текста</button></div>
   </form>
   {message&&!ready&&<p>След промяна на периода генерирайте текста отново.</p>}
   {state.status!=="idle"&&<p role="status">{state.message}</p>}
   <div className={ui.actions}>
    {ready&&mailOk&&<a className={ui.secondary} href={"mailto:"+encodeURIComponent(email.trim())+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(message)}>Имейл ↗</a>}
    {ready&&digits&&<><a className={ui.secondary} href={"https://wa.me/"+digits+"?text="+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>
     <a className={ui.secondary} onClick={()=>void copy()} href={"viber://chat?number="+encodeURIComponent("+"+digits)}>Viber</a></>}
   </div>
   {notice&&<p role="status">{notice}</p>}
   <p>За Viber копирайте текста и го поставете в чата. Изпратете съобщението в избраното приложение.</p>
  </dialog>
 </>;
}
