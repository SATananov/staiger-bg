"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {useRef,useState,type FormEvent} from "react";
import styles from "./quote-email.module.css";

const words={
 bg:{button:"По имейл",title:"Подготовка на имейл",to:"Получател",subject:"Тема",message:"Съобщение",pdf:"Запази PDF",open:"Отвори имейла",close:"Затвори",help:"Запази документа като PDF, после го прикачи в пощенската програма. Провери получателя преди изпращане.",quote:"Търговска оферта",contract:"Договор за наем",draft:"Чернова",body:"Здравейте,\n\nИзпращаме Ви документа за преглед.\n\nПоздрави,\nЩайгер БГ"},
 en:{button:"By email",title:"Prepare email",to:"Recipient",subject:"Subject",message:"Message",pdf:"Save PDF",open:"Open email",close:"Close",help:"Save the document as PDF, then attach it in your mail app. Check the recipient before sending.",quote:"Commercial quotation",contract:"Rental agreement",draft:"Draft",body:"Hello,\n\nPlease find the document for your review.\n\nKind regards,\nStaiger BG"},
 el:{button:"Με email",title:"Προετοιμασία email",to:"Παραλήπτης",subject:"Θέμα",message:"Μήνυμα",pdf:"Αποθήκευση PDF",open:"Άνοιγμα email",close:"Κλείσιμο",help:"Αποθηκεύστε το PDF και επισυνάψτε το στο πρόγραμμα email. Ελέγξτε τον παραλήπτη πριν την αποστολή.",quote:"Εμπορική προσφορά",contract:"Σύμβαση μίσθωσης",draft:"Σχέδιο",body:"Καλημέρα σας,\n\nΣας στέλνουμε το έγγραφο για εξέταση.\n\nΜε εκτίμηση,\nStaiger BG"},
 sr:{button:"Putem emaila",title:"Priprema emaila",to:"Primalac",subject:"Naslov",message:"Poruka",pdf:"Sačuvaj PDF",open:"Otvori email",close:"Zatvori",help:"Sačuvajte PDF i priložite ga u programu za email. Proverite primaoca pre slanja.",quote:"Komercijalna ponuda",contract:"Ugovor o zakupu",draft:"Nacrt",body:"Poštovani,\n\nŠaljemo vam dokument na pregled.\n\nSrdačan pozdrav,\nStaiger BG"}
};
export function QuoteEmail({email,number,language,contract,draft}:{email:string|null|undefined;number:string;language:string;contract:boolean;draft:boolean}){
 const w=words[language.slice(0,2) as keyof typeof words]??words.bg;
 const dialog=useRef<HTMLDialogElement>(null);
 const [to,setTo]=useState(email??"");
 const [subject,setSubject]=useState((contract?w.contract:w.quote)+" OFF-"+number+(draft?" · "+w.draft:""));
 const [body,setBody]=useState(w.body);
 function openMail(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const address=to.trim();
  if(!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(address))return;
  window.location.href="mailto:"+encodeURIComponent(address)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
  dialog.current?.close();
 }
 function print(){
  dialog.current?.close();
  requestAnimationFrame(()=>window.print());
 }
 return <>
  <button type="button" onClick={()=>openFloatingDialog(dialog.current)}>{w.button}</button>
  <dialog data-admin-window-scroll="true" ref={dialog} className={styles.dialog} aria-labelledby="quote-email-title">
   <div className="admin-window-content admin-window-form-content">
   <form onSubmit={openMail}>
    <h2 id="quote-email-title">{w.title}</h2><p>{w.help}</p>
    <label>{w.to}<input type="email" required value={to} onChange={e=>setTo(e.target.value)}/></label>
    <label>{w.subject}<input required maxLength={200} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
    <label>{w.message}<textarea rows={7} maxLength={4000} value={body} onChange={e=>setBody(e.target.value)}/></label>
    <div className={styles.actions}>
     <button type="button" onClick={print}>{w.pdf}</button>
     <button type="submit">{w.open}</button>
     <button type="button" onClick={()=>dialog.current?.close()}>{w.close}</button>
    </div>
   </form>
    </div>
  </dialog>
 </>;
}
