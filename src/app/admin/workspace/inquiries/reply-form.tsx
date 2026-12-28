"use client";
import {useFormStatus} from "react-dom";
import {saveBusinessReply} from "./reply-actions";
import styles from "./inquiries.module.css";
function Actions({canSend}:{canSend:boolean}){
 const {pending}=useFormStatus();
 return <div className={styles.nav}>
 <button className={styles.secondary} name="action" value="save" disabled={pending}>Запази чернова</button>
 {canSend&&<button className={styles.primary} name="action" value="send" disabled={pending}>Изпрати отговор</button>}
 </div>;
}
export function ReplyForm({canSend,enquiry,token,address,subject,body,draft}:{canSend:boolean;enquiry:string;token:string;address:string;subject:string;body:string;draft?:{id:string;version:number}}){
 return <form action={saveBusinessReply} className={styles.replyForm}
 onSubmit={e=>{const b=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
  if(b?.value==="send"&&!window.confirm("Да изпратим ли отговора до "+address+"?"))e.preventDefault();
 }}>
 <input type="hidden" name="enquiry" value={enquiry}/><input type="hidden" name="token" value={token}/>
 <input type="hidden" name="id" value={draft?.id??""}/><input type="hidden" name="version" value={draft?.version??""}/>
 <p className={styles.hint}>До {address}</p>
 <label>Тема<input name="subject" defaultValue={subject} maxLength={200}/></label>
 <label>Отговор<textarea name="body" defaultValue={body} maxLength={12000} rows={7}/></label>
 <Actions canSend={canSend}/>
 </form>;
}
