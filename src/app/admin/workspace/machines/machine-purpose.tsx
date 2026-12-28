"use client";
import {useState} from "react";
import Link from "next/link";
import {AdminText} from "@/lib/admin/admin-locale-context";
import styles from "@/app/admin/admin.module.css";
import {saveMachinePurpose} from "./purpose-actions";
import ui from "./purpose-buttons.module.css";

type Listing={kind:string;publication_status:string;deleted_at?:string|null};
type Props={machineId:string;version:number;listings:Listing[];owner:boolean;saved:boolean;error?:string};
const messages:Record<string,string>={
 conflict:"Досието е променено. Презаредете страницата и опитайте отново.",
 rights:"За публикувана оферта е необходимо потвърждение от собственик с MFA.",
 blocked:"Проверете потвърждението за архивиране и активните или бъдещите наеми.",
 code:"Кодът на новата обява вече се използва. Проверете кодовете в каталога.",
 failed:"Промяната не е записана. Проверете достъпа и опитайте отново."
};
export function MachinePurpose(props:Props){
 return <PurposeForm key={props.machineId+":"+props.version+":"+String(props.saved)} {...props}/>;
}
function PurposeForm({machineId,version,listings,owner,saved,error}:Props){
 const find=(kind:string)=>listings.find(l=>l.kind===kind&&!l.deleted_at);
 const rental=find("rental"),sale=find("sale");
 const enabled=(l?:Listing)=>Boolean(l&&l.publication_status!=="archived");
 const initial={rental:enabled(rental),sale:enabled(sale)};
 const [selected,setSelected]=useState(initial);
 const [confirmed,setConfirmed]=useState(false);
 const changed=selected.rental!==initial.rental||selected.sale!==initial.sale;
 const archiving=(rental?.publication_status==="published"&&!selected.rental)||
  (sale?.publication_status==="published"&&!selected.sale);
 const change=(kind:"rental"|"sale",value:boolean)=>{setSelected(s=>({...s,[kind]:value}));setConfirmed(false);};
 const status=(l?:Listing)=>!l?"Без обява":l.publication_status==="published"?"Публикувана":
  l.publication_status==="archived"?"Архивирана":"Чернова";
 return <section id="machine-purpose" className={styles.section}>
  <h2><AdminText text="Наем и продажба"/></h2>
  <p className={styles.muted}><AdminText text="Изберете как да се предлага машината. След запис новите и възстановените обяви остават чернови за преглед."/></p>
  {saved&&!changed&&<p role="status"><AdminText text="Изборът е записан."/></p>}
  {error&&<p role="alert">{messages[error]??messages.failed}</p>}
  <form action={saveMachinePurpose} className={styles.form}>
   <input type="hidden" name="machineId" value={machineId}/>
   <input type="hidden" name="rowVersion" value={version}/>
   <div className={styles.grid}>
    {([["rental","Под наем",rental],["sale","За продажба",sale]] as const).map(([kind,label,listing])=>{
     const locked=!owner&&listing?.publication_status==="published";
     return <fieldset className={`${styles.section} ${ui.choice}`} key={kind}>
      <legend><label className={ui.choiceLabel}>
       <input type="checkbox" name={kind} checked={selected[kind]} disabled={locked} onChange={e=>change(kind,e.target.checked)}/>
       <AdminText text={label}/>
      </label></legend>
      {locked&&initial[kind]&&<input type="hidden" name={kind} value="on"/>}
      <p className={styles.muted}><AdminText text={status(listing)}/></p>
      {locked?<p className={styles.muted}><AdminText text="Промяна само от собственик"/></p>:
       <p className={styles.muted}><AdminText text={selected[kind]!==initial[kind]?"Промяната ще се приложи след запис.":listing?"Отворете обявата за подробности.":"Изберете отметката и запазете, за да създадете чернова."}/></p>}
      {listing&&listing.publication_status!=="archived"&&
       <Link className={`${styles.secondary} ${ui.offer}`} href={`/admin/workspace/machines/${machineId}?tab=${kind}`}>
        <AdminText text={kind==="rental"?"Отвори обявата за наем":"Отвори обявата за продажба"}/>
       </Link>}
     </fieldset>;
    })}
   </div>
   {owner&&archiving&&<label className={ui.confirm}>
    <input type="checkbox" name="confirmArchive" checked={confirmed} required onChange={e=>setConfirmed(e.target.checked)}/>
    <AdminText text="Потвърждавам архивирането на изключената публикувана обява."/>
   </label>}
   <div className={ui.saveRow}>
    <button className={styles.button} type="submit" disabled={!changed||(archiving&&!confirmed)}><AdminText text="Запази избора"/></button>
    {!changed&&<span className={styles.muted}><AdminText text="Няма незапазени промени."/></span>}
   </div>
  </form>
 </section>;
}
