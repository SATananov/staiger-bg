"use client";
import {confirmAction} from "@/lib/admin/confirm-action";
import {useState} from "react";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import styles from "@/app/admin/admin.module.css";
import {machineTextRevisionAction} from "./actions";
import css from "./accordion-editor.module.css";

type Item={kind:"machine"|"listing";id:string;locale:string;title:string;description:string};
const languages=[["bg-BG","Български"],["en-GB","English"],["el-GR","Ελληνικά"],["sr-Latn-RS","Srpski"]] as const;

export function AccordionEditor({machineId,initial,version,baseVersion,stale,owner,offerKinds}:{
 machineId:string;initial:Item[];version:number;baseVersion:number;stale:boolean;owner:boolean;offerKinds:Record<string,string>;
}){
 const {t}=useAdminLocale();
 const [items,setItems]=useState(initial);
 const dirty=JSON.stringify(items)!==JSON.stringify(initial);
 const update=(id:string,field:"title"|"description",value:string)=>
   setItems(previous=>previous.map(item=>item.id===id?{...item,[field]:value}:item));
 function languageFields(locale:string){
   const rows=items.filter(item=>item.locale===locale);
   if(!rows.length)return <p className={css.empty}>{t("Няма съществуващ текст за този език.")}</p>;
   return <div className={css.cards}>{rows.map(item=>{
     const label=item.kind==="machine"?"Машина":offerKinds[item.id]==="sale"?"Продажба":offerKinds[item.id]==="rental"?"Наем":"Оферта";
     return <section className={css.card} key={item.id}>
       <h3>{t(label)}</h3>
       <label className={css.field}><span>{t("Заглавие")}</span>
         <input name={"title_"+item.id} value={item.title} maxLength={240}
           onChange={e=>update(item.id,"title",e.target.value)}/>
       </label>
       <label className={css.field}><span>{t("Описание")}</span>
         <textarea name={"description_"+item.id} value={item.description} maxLength={5000} rows={5}
           onChange={e=>update(item.id,"description",e.target.value)}/>
       </label>
     </section>;
   })}</div>;
 }
 return <form className={css.editor} action={machineTextRevisionAction}>
   <input type="hidden" name="machineId" value={machineId}/>
   <input type="hidden" name="version" value={version}/>
   <input type="hidden" name="baseVersion" value={baseVersion}/>
   <input type="hidden" name="items" value={JSON.stringify(items)}/>
   <section className={css.language}>
     <h2 className={css.heading}>Български</h2>
     {languageFields("bg-BG")}
   </section>
   {languages.slice(1).map(([locale,name])=><details className={css.language} key={locale}>
     <summary className={css.summary}><span>{name}</span><span className={css.expand} aria-hidden="true"/></summary>
     <div className={css.expanded}>{languageFields(locale)}</div>
   </details>)}
   <div className={css.actions}>
     <button className={styles.button} name="action" value="save" disabled={stale||!items.length}>{t("Запази чернова")}</button>
     {owner&&version>0&&<button className={styles.secondary} name="action" value="publish" formNoValidate disabled={stale||dirty}
       onClick={async e=>{e.preventDefault();const b=e.currentTarget;if(await confirmAction(t("Да публикуваме ли запазената чернова?")))b.form?.requestSubmit(b);}}>{t("Публикувай запазената чернова")}</button>}
     {version>0&&<button className={styles.secondary} name="action" value="discard" formNoValidate
       onClick={async e=>{e.preventDefault();const b=e.currentTarget;if(await confirmAction(t("Да откажем ли черновата?")))b.form?.requestSubmit(b);}}>{t("Откажи черновата")}</button>}
   </div>
   {dirty&&<p className={css.hint}>{t("Има незапазени промени.")}</p>}
 </form>;
}
