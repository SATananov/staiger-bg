"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {confirmAction} from "@/lib/admin/confirm-action";
import {useRef,useState} from "react";
import {saveServiceRequestReply} from "./request-reply-action";
import ui from "./request-reply.module.css";
import {asReplyLanguage,replyLanguageNames,replyLanguages,serviceReplyText,type ReplyLanguage} from "@/lib/customer-reply-language";

type Draft={proposed_date:string;proposed_time:string;email:string;phone:string;subject:string;message:string;language?:ReplyLanguage};
export type ReplyContext={name:string;requested_date:string;email:string;phone:string;language?:ReplyLanguage;draft:Draft|null};

function whatsappNumber(value:string){
 const n=value.replace(/[\s().-]/g,"");
 if(/^\+[1-9]\d{7,14}$/.test(n))return n.slice(1);
 if(/^00[1-9]\d{7,14}$/.test(n))return n.slice(2);
 if(/^0[1-9]\d{7,8}$/.test(n))return "359"+n.slice(1);
 if(/^359\d{7,9}$/.test(n))return n;
 return "";
}
export function ServiceRequestReply({orderId,number,context,open=false}:{orderId:string;number:string;context:ReplyContext;open?:boolean}){
 const d=context.draft;
 const [language,setLanguage]=useState<ReplyLanguage>(asReplyLanguage(d?.language??context.language));
 const [date,setDate]=useState(d?.proposed_date??"");
 const [time,setTime]=useState(d?.proposed_time??"");
 const [email,setEmail]=useState(context.email);
 const [phone,setPhone]=useState(context.phone);
 const [subject,setSubject]=useState(d?.subject??serviceReplyText(asReplyLanguage(d?.language??context.language),context.name,number,"","").subject);
 const [message,setMessage]=useState(d?.message??"");
 const [copyStatus,setCopyStatus]=useState("");
 const [generatedFor,setGeneratedFor]=useState(d?.language?d.proposed_date+"|"+d.proposed_time+"|"+d.language:"");
 const body=useRef<HTMLTextAreaElement>(null);
 const digits=whatsappNumber(phone);
 const mailOk=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
 const current=date+"|"+time+"|"+language;
 const ready=!!date&&!!message.trim()&&generatedFor===current;
 async function generate(){
  if(!date)return;
  const text=serviceReplyText(language,context.name,number,date,time).message;
  if(message&&message!==text&&!await confirmAction("Да заменим ли текущия текст с ново предложение?"))return;
  setMessage(text);setSubject(serviceReplyText(language,context.name,number,date,time).subject);setGeneratedFor(current);setCopyStatus("");
 }
 async function copy(){
  try{await navigator.clipboard.writeText(message);setCopyStatus("Текстът е копиран.");}
  catch{body.current?.focus();body.current?.select();setCopyStatus("Текстът е маркиран. Натиснете Ctrl+C.");}
 }
 return <details id="client-reply" className={ui.panel} open={open}>
  <summary>Отговор до клиента · предложение за посещение</summary>
  <ol className={ui.steps}><li>Проверете графика и изберете предложена дата.</li><li>Генерирайте и прегледайте текста.</li><li>Запазете черновата и отворете имейла.</li><li>Натиснете „Изпрати“ в имейл приложението.</li></ol>
  {context.requested_date&&<p>Желана дата от клиента · {context.requested_date.split("-").reverse().join(".")}</p>}
  <p>Проверете графика на екипите и задайте дата, която можете да предложите.</p>
  <a className={ui.link} href={"/admin/workspace/services?view=schedule"+(date?"&day="+date:"")} target="_blank" rel="noopener noreferrer">Отвори сервизния график ↗</a>
  <form action={saveServiceRequestReply} className={ui.form}>
   <input type="hidden" name="order_id" value={orderId}/>
   <div className={ui.grid}>
    <label>Език на отговора<select name="language" value={language} onChange={async e=>{const next=asReplyLanguage(e.target.value);if(message&&!await confirmAction("Да сменим езика и да генерираме нов текст?"))return;setLanguage(next);setMessage("");setSubject(serviceReplyText(next,context.name,number,"","").subject);setGeneratedFor("");setCopyStatus("");}}>{replyLanguages.map(code=><option key={code} value={code}>{replyLanguageNames[code]}</option>)}</select></label>
    <label>Предложена дата *<BulgarianDateInput name="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
    <label>Час по желание<input name="time" type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
    <label>Имейл<input name="email" type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <label>Телефон за WhatsApp / Viber<input name="phone" type="tel" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
   </div>
   <div><button type="button" className={ui.secondary} disabled={!date} onClick={generate}>Генерирай текст</button></div>
   <label>Тема на имейла<input name="subject" required maxLength={200} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
   <label>Съобщение *<textarea ref={body} name="message" required maxLength={4000} rows={7} value={message} onChange={e=>{setMessage(e.target.value);setCopyStatus("");}}/></label>
   <div className={ui.actions}><button type="submit" className={ui.primary} disabled={!ready}>Запази черновата</button>
    <button type="button" className={ui.secondary} disabled={!message.trim()} onClick={copy}>Копирай текста</button>
   </div>
  </form>
  {message&&!ready&&<p>След промяна на датата или часа генерирайте текста отново.</p>}
  <div className={ui.actions}>
   {ready&&mailOk&&<a className={ui.secondary} href={"mailto:"+encodeURIComponent(email.trim())+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(message)}>Отвори готовия имейл ↗</a>}
   {ready&&digits&&<><a className={ui.secondary} href={"https://wa.me/"+digits+"?text="+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>
    <a className={ui.secondary} href={"viber://chat?number="+encodeURIComponent("+"+digits)}>Viber · отвори чат</a></>}
  </div>
  {ready&&!mailOk&&<p>За имейл въведете адрес на получателя.</p>}
  {ready&&digits&&<p>За Viber копирайте текста и го поставете в чата.</p>}
  {copyStatus&&<p role="status">{copyStatus}</p>}
  <p>Изпращането се потвърждава в избраното приложение. Черновата не резервира екип.</p>
 </details>;
}
