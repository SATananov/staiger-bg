import Link from "next/link";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import {rentalWords} from "@/lib/admin/rental-document-labels";
import {adminStyles as styles} from "@/app/admin/admin-ui";
import type {Locale} from "@/config/locales";
import type {requireStaffPage} from "@/lib/admin/access";
import {CustomerQuoteList} from "./customer-quote-list";

const labels={
 bg:{title:"Оферти и договори",new:"+ Нова оферта",empty:"Няма оферти за клиента.",error:"Офертите временно не са достъпни."},
 en:{title:"Quotes and agreements",new:"+ New quote",empty:"No customer quotes.",error:"Quotes are temporarily unavailable."},
 el:{title:"Προσφορές και συμβάσεις",new:"+ Νέα προσφορά",empty:"Δεν υπάρχουν προσφορές.",error:"Οι προσφορές δεν είναι διαθέσιμες."},
 sr:{title:"Ponude i ugovori",new:"+ Nova ponuda",empty:"Nema ponuda.",error:"Ponude nisu dostupne."}
};
export async function CustomerQuoteLinks({customerId,archived,locale,client}:{customerId:string;archived:boolean;locale:Locale;client:Awaited<ReturnType<typeof requireStaffPage>>["client"]}){
 const w=labels[locale],r=rentalWords(locale);
 const {data,error}=await client.rpc("admin_rental_connections",{p_customer_id:customerId,p_quote_id:null});
 const rows=(Array.isArray(data?.quotes)?data.quotes:[]) as {id:string;number:string;state:string;kind:string;machine:string}[];
 const valid=rows.filter(q=>typeof q.id==="string"&&QUOTE_UUID.test(q.id));
 return <div>
  {!archived&&<p><Link className={styles.button} href={QUOTE_PATH+"/new?customerId="+customerId}>{w.new}</Link></p>}
  {error?<p role="alert">{w.error}</p>:valid.length===0?<p>{w.empty}</p>:
   <CustomerQuoteList rows={valid} locale={locale} draft={r.draft} finalLabel={r.final} documents={r.title}/>}
 </div>;
}
