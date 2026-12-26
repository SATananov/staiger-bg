"use client";
import {useState} from "react";
import styles from "./inquiries.module.css";
export function ReplyComposer({address,subject,body}:{address:string;subject:string;body:string}){
 const [title,setTitle]=useState(subject);
 const [message,setMessage]=useState(body);
 const [ready,setReady]=useState(false);
 const href="mailto:"+encodeURIComponent(address)+"?subject="+encodeURIComponent(title)+"&body="+encodeURIComponent(message);
 return <details className={styles.accordion} open>
 <summary>Нов отговор</summary>
 <div className={styles.accordionBody}>
 <p className={styles.hint}>До {address}</p>
 <label>Тема<input value={title} maxLength={200} onChange={e=>{setTitle(e.target.value);setReady(false);}}/></label>
 <label>Текст на отговора<textarea value={message} maxLength={4000} rows={5} onChange={e=>{setMessage(e.target.value);setReady(false);}}/></label>
 <div className={styles.nav}><a className={styles.primary} href={href} onClick={e=>{if(!title.trim()||!message.trim()){e.preventDefault();return;}setReady(true);}}>Отвори в пощата ↗</a></div>
 <p className={styles.hint} role="status">{ready?"Проверете и изпратете писмото в пощенската програма.":"Изпращането става през пощенската програма. Текстът тук се пази само докато запитването е отворено."}</p>
 </div></details>
}
