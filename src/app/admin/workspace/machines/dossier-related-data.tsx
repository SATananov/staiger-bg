import Link from "next/link";
import {adminStyles as styles} from "@/app/admin/admin-ui";
import {AdminText} from "@/lib/admin/admin-locale-context";

type Listing={id:string;kind:string};
type Translation={listing_id:string;locale:string;title:string|null;description:string|null;review_status:string;publication_status:string};
type Event={event_id:number|string;occurred_at:string;action:string;entity_type:string};
const languages=[["bg-BG","Български"],["en-GB","English"],["el-GR","Ελληνски"],["sr-Latn-RS","Сръбски"]] as const;

export function ListingLanguageSummary({machineId,listings,rows,failed,canRevise}:{
 machineId:string;listings:Listing[];rows:Translation[];failed:boolean;canRevise:boolean;
}){
 return <section className={styles.section}>
  <h2><AdminText text="Преводи на обявите"/></h2>
  {failed?<p role="status"><AdminText text="Преводите временно не са достъпни."/></p>:
   !listings.length?<p><AdminText text="Няма свързани обяви."/></p>:listings.map(l=><section className={styles.section} key={l.id}>
    <h3><AdminText text={l.kind==="sale"?"Продажба":"Наем"}/></h3>
    {languages.map(([locale,label])=>{const row=rows.find(x=>x.listing_id===l.id&&x.locale===locale);
      return <details key={locale}><summary>{label} · <AdminText text={row?"Има текст":"Не е попълнен"}/></summary>
       <p><strong>{row?.title||"—"}</strong></p><p>{row?.description||"—"}</p>
      </details>})}
   </section>)}
  {canRevise&&<Link className={styles.secondary} href={`/admin/workspace/machines/${machineId}/revision`}><AdminText text="Редакция на публикувани текстове"/></Link>}
 </section>;
}

export function DossierEventSummary({rows,failed,allowed}: {rows:Event[];failed:boolean;allowed:boolean}){
 return <section className={styles.section}>
  <h2><AdminText text="Последни записани действия"/></h2>
  {!allowed?<p><AdminText text="Одитните записи са достъпни за администратор и собственик."/></p>:
   failed?<p role="status"><AdminText text="Историята временно не е достъпна."/></p>:
   !rows.length?<p><AdminText text="Няма намерени свързани одитни записи."/></p>:
   <><p className={styles.muted}><AdminText text="Показват се до 100 свързани одитни записа."/></p>
    <ul>{rows.map(e=><li key={e.event_id}>{new Date(e.occurred_at).toLocaleString("bg-BG")} · {e.entity_type} · {e.action}</li>)}</ul></>}
 </section>;
}
