import Link from "next/link";
import {machineLabels} from "@/lib/admin/quote-machine-labels";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {quoteUi} from "@/lib/admin/quote-ui";
import {QUOTE_PATH,QUOTE_UUID,parseQuote} from "@/lib/admin/client-quote";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {clientQuoteAction,syncQuoteCalendar} from "../actions";
import {RentalFields} from "../rental-fields";
import {CommercialFields} from "../commercial-fields";
import {rentalText} from "@/lib/admin/rental-labels";
import {rentalWords} from "@/lib/admin/rental-document-labels";

export default async function QuoteDetail({params,searchParams}:{params:Promise<{quoteId:string}>;searchParams:Promise<{error?:string;saved?:string;calendar_error?:string;calendar_saved?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const {quoteId}=await params;if(!QUOTE_UUID.test(quoteId))notFound();
 const [query,locale,result]=await Promise.all([searchParams,getAdminLocale(),staff.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:quoteId,p_version:null,p_data:null})]);
 const t=(s:string)=>quoteUi(locale,s);const q=parseQuote(result.data);
 if(result.error||!q)return <AdminFrame signedIn staff={staff}><Feedback>{t("Офертата временно не е достъпна.")}</Feedback><Link href={QUOTE_PATH}>{t("Назад")}</Link></AdminFrame>;
 const connection=await staff.client.rpc("admin_rental_connections",{p_customer_id:null,p_quote_id:quoteId});
 const customerId=connection.data?.customer_id;
 const rl=rentalText(({bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const)[locale]);
 const ml=machineLabels(locale);
 const hidden=(action:string)=><><input type="hidden" name="action" value={action}/><input type="hidden" name="id" value={q.id}/><input type="hidden" name="version" value={q.version}/></>;
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href={QUOTE_PATH}>{t("Назад към клиентските оферти")}</Link>
  {typeof customerId==="string"&&QUOTE_UUID.test(customerId)&&<p><Link className={styles.secondary} href={"/admin/workspace/customers/"+customerId}>{({bg:"Отвори клиента",en:"Open customer",el:"Άνοιγμα πελάτη",sr:"Otvori klijenta"} as const)[locale]}</Link></p>}
  <h1>OFF-{q.number}</h1><p>{q.snapshot.customer.name} · {q.snapshot.machine.code} · {q.state==="draft"?t("Чернова"):t("Завършена")}</p>
  <section className={styles.section} aria-label={ml.machine}>
   <h2>{ml.machine}</h2>
   <dl>{[[ml.title,q.snapshot.machine.title],[ml.model,q.snapshot.machine.model],[ml.maker,q.snapshot.machine.manufacturer],[ml.inventory,q.snapshot.machine.catalog_number],[ml.code,q.snapshot.machine.code]].map(([label,value])=><div key={label}><dt><strong>{label}</strong></dt><dd>{value||ml.missing}</dd></div>)}</dl>
  </section>
  {query.error&&<Feedback>{({
    bg:query.error==="conflict"?"Офертата е променена от друг служител. Обновете страницата.":query.error==="fields"?"Проверете периода, датите, цената, валутата, ДДС и валидността.": "Записът не е потвърден. Проверете връзката с базата и миграциите.",
    en:"Save failed. Check the fields, or refresh if the quotation changed.",
    el:"Η αποθήκευση απέτυχε. Ελέγξτε τα πεδία και ανανεώστε τη σελίδα.",
    sr:"Čuvanje nije uspelo. Proverite polja i osvežite stranicu."
  } as const)[locale]}</Feedback>}
  {query.calendar_error&&<Feedback>Офертата е завършена, но записът в календара не е потвърден. Проверете връзката с машината и опитайте отново.</Feedback>}
  {query.calendar_saved&&<Feedback ok>Записът в календара е потвърден.</Feedback>}
  {q.state==="final"&&staff.roles.some(r=>r==="owner"||r==="admin")&&<form action={syncQuoteCalendar}>
   <input type="hidden" name="id" value={q.id}/><button className={styles.secondary}>Синхронизирай с календара</button>
  </form>}
  {query.saved&&<Feedback ok>{t("Действието е изпълнено.")}</Feedback>}
  <p><Link className={styles.secondary} href={QUOTE_PATH+"/"+q.id+"/print"} target="_blank">{t("Преглед / PDF")}</Link></p>
  {q.state==="draft"&&q.snapshot.machine.kind==="rental"&&<section className={styles.section}>
    <h2>{rentalWords(locale).title}</h2><p>{({
     bg:"Договорите и протоколите се създават след завършване на офертата. Попълнете периода, началото, края, цената, валутата, режима на ДДС, валидността и името на изготвилия.",
     en:"Documents become available after finalizing. Enter the period, dates, price, currency, VAT treatment, validity and preparer.",
     el:"Τα έγγραφα είναι διαθέσιμα μετά την ολοκλήρωση. Συμπληρώστε περίοδο, ημερομηνίες, τιμή, νόμισμα, ΦΠΑ, ισχύ και συντάκτη.",
     sr:"Dokumenti su dostupni nakon završetka. Unesite period, datume, cenu, valutu, PDV režim, važenje i sastavljača."
    } as const)[locale]}</p></section>}
  {q.state==="final"&&q.snapshot.machine.kind==="rental"&&<p><Link className={styles.secondary} href={QUOTE_PATH+"/"+q.id+"/documents"}>{rentalWords(locale).title}</Link></p>}
  {q.state==="draft"&&<>
   <form action={clientQuoteAction} className={styles.form}>
    {hidden("save")}
    <fieldset className={styles.section}><legend>{rl.lessor} / {rl.lessee}</legend>
     <p><strong>{q.snapshot.machine.kind==="rental"?rl.lessor:t("Оферент")}</strong> · {q.snapshot.company.name||"—"}</p>
     <p><strong>{q.snapshot.machine.kind==="rental"?rl.lessee:t("Клиент")}</strong> · {q.snapshot.customer.legal_name||q.snapshot.customer.name}</p>
     <label className={styles.field}>{rl.prepared} *
      <input name="prepared_name" maxLength={160} required defaultValue={q.terms.prepared_name||q.snapshot.prepared_name||""}/></label>
     <details>
      <summary>{rl.representative}</summary>
      <label className={styles.field}>{rl.lessor} · {rl.representative}<input name="lessor_signer" maxLength={160} defaultValue={q.terms.lessor_signer||q.snapshot.lessor_representative||""}/></label>
      <label className={styles.field}>{rl.lessee} · {rl.representative}<input name="lessee_signer" maxLength={160} defaultValue={q.terms.lessee_signer||q.snapshot.lessee_representative||""}/></label>
     </details>
    </fieldset>
    {q.snapshot.machine.kind==="rental"&&<RentalFields terms={q.terms} locale={locale}/>}
    <CommercialFields terms={q.terms} country={q.snapshot.customer.country} rental={q.snapshot.machine.kind==="rental"} locale={locale}/>
    <button className={styles.button}>{t("Запази чернова")}</button>
   </form>
   {q.terms.net&&<form action={clientQuoteAction} className={styles.section}>{hidden("finalize")}<p>{t("Завършването заключва записаните условия. Проверете PDF прегледа преди това.")}</p><button className={styles.secondary}>{t("Завърши офертата")}</button></form>}
  </>}
 </AdminFrame>;
}

