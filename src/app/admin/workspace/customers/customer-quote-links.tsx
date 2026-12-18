import Link from "next/link";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import {rentalWords} from "@/lib/admin/rental-document-labels";
import {adminStyles as styles} from "@/app/admin/admin-ui";
import type {Locale} from "@/config/locales";
import type {requireStaffPage} from "@/lib/admin/access";

const labels={
 bg:{title:"Оферти и договори",new:"Нова оферта",open:"Отвори офертата",empty:"Няма оферти за клиента.",error:"Офертите временно не са достъпни."},
 en:{title:"Quotes and agreements",new:"New quote",open:"Open quote",empty:"No customer quotes.",error:"Quotes are temporarily unavailable."},
 el:{title:"Προσφορές και συμβάσεις",new:"Νέα προσφορά",open:"Άνοιγμα προσφοράς",empty:"Δεν υπάρχουν προσφορές.",error:"Οι προσφορές δεν είναι διαθέσιμες."},
 sr:{title:"Ponude i ugovori",new:"Nova ponuda",open:"Otvori ponudu",empty:"Nema ponuda.",error:"Ponude nisu dostupne."}
};
export async function CustomerQuoteLinks({customerId,archived,locale,client}:{customerId:string;archived:boolean;locale:Locale;client:Awaited<ReturnType<typeof requireStaffPage>>["client"]}){
 const w=labels[locale],r=rentalWords(locale);
 const {data,error}=await client.rpc("admin_rental_connections",{p_customer_id:customerId,p_quote_id:null});
 const rows=(Array.isArray(data?.quotes)?data.quotes:[]) as {id:string;number:string;state:string;kind:string;machine:string}[];
 return <section className={styles.section}><h2>{w.title}</h2>
  {!archived&&<p><Link className={styles.button} href={QUOTE_PATH+"/new?customerId="+customerId}>{w.new}</Link></p>}
  {error?<p role="alert">{w.error}</p>:rows.length===0?<p>{w.empty}</p>:rows.filter(q=>QUOTE_UUID.test(q.id)).map(q=>
   <div className={styles.section} key={q.id}><strong>OFF-{q.number.padStart(6,"0")}</strong> · {q.machine} · {q.state==="draft"?r.draft:r.final}
    <p><Link className={styles.secondary} href={QUOTE_PATH+"/"+q.id}>{w.open}</Link>
     {q.kind==="rental"&&q.state==="final"&&<> · <Link className={styles.secondary} href={QUOTE_PATH+"/"+q.id+"/documents"}>{r.title}</Link></>}
    </p></div>)}
 </section>;
}
