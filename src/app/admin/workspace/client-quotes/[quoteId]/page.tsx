import Link from "next/link";
import {machineLabels} from "@/lib/admin/quote-machine-labels";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {quoteUi} from "@/lib/admin/quote-ui";
import {QUOTE_PATH,QUOTE_UUID,parseQuote} from "@/lib/admin/client-quote";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {clientQuoteAction} from "../actions";
import {RentalFields} from "../rental-fields";
import {CommercialFields} from "../commercial-fields";
import {rentalText} from "@/lib/admin/rental-labels";

export default async function QuoteDetail({params,searchParams}:{params:Promise<{quoteId:string}>;searchParams:Promise<{error?:string;saved?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const {quoteId}=await params;if(!QUOTE_UUID.test(quoteId))notFound();
 const [query,locale,result]=await Promise.all([searchParams,getAdminLocale(),staff.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:quoteId,p_version:null,p_data:null})]);
 const t=(s:string)=>quoteUi(locale,s);const q=parseQuote(result.data);
 if(result.error||!q)return <AdminFrame signedIn staff={staff}><Feedback>{t("Офертата временно не е достъпна.")}</Feedback><Link href={QUOTE_PATH}>{t("Назад")}</Link></AdminFrame>;
 const rl=rentalText(({bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const)[locale]);
 const ml=machineLabels(locale);
 const hidden=(action:string)=><><input type="hidden" name="action" value={action}/><input type="hidden" name="id" value={q.id}/><input type="hidden" name="version" value={q.version}/></>;
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href={QUOTE_PATH}>{t("Назад към клиентските оферти")}</Link>
  <h1>OFF-{q.number}</h1><p>{q.snapshot.customer.name} · {q.snapshot.machine.code} · {q.state==="draft"?t("Чернова"):t("Завършена")}</p>
  <section className={styles.section} aria-label={ml.machine}>
   <h2>{ml.machine}</h2>
   <dl>{[[ml.title,q.snapshot.machine.title],[ml.model,q.snapshot.machine.model],[ml.maker,q.snapshot.machine.manufacturer],[ml.inventory,q.snapshot.machine.catalog_number],[ml.code,q.snapshot.machine.code]].map(([label,value])=><div key={label}><dt><strong>{label}</strong></dt><dd>{value||ml.missing}</dd></div>)}</dl>
  </section>
  {query.error&&<Feedback>{t("Промяната не беше записана. Проверете стойностите и обновете страницата.")}</Feedback>}
  {query.saved&&<Feedback ok>{t("Действието е изпълнено.")}</Feedback>}
  <p><Link className={styles.secondary} href={QUOTE_PATH+"/"+q.id+"/print"} target="_blank">{t("Преглед / PDF")}</Link></p>
  {q.state==="final"&&q.snapshot.machine.kind==="rental"&&<p><Link className={styles.secondary} href={QUOTE_PATH+"/"+q.id+"/contract"} target="_blank">{rl.contract}</Link></p>}
  {q.state==="draft"&&<>
   <form action={clientQuoteAction} className={styles.form}>
    {hidden("save")}
    <fieldset className={styles.section}><legend>{rl.lessor} / {rl.lessee}</legend>
     <p><strong>{q.snapshot.machine.kind==="rental"?rl.lessor:t("Оферент")}</strong> · {q.snapshot.company.name||"—"}</p>
     <p><strong>{q.snapshot.machine.kind==="rental"?rl.lessee:t("Клиент")}</strong> · {q.snapshot.customer.legal_name||q.snapshot.customer.name}</p>
     <p><strong>{rl.prepared}</strong> · {q.terms.prepared_name||q.snapshot.prepared_name||"—"}</p>
     <details>
      <summary>{rl.representative}</summary>
      <label className={styles.field}>{rl.lessor} · {rl.representative}<input name="lessor_signer" maxLength={160} defaultValue={q.terms.lessor_signer||q.snapshot.lessor_representative||""}/></label>
      <label className={styles.field}>{rl.lessee} · {rl.representative}<input name="lessee_signer" maxLength={160} defaultValue={q.terms.lessee_signer||q.snapshot.lessee_representative||""}/></label>
      <label className={styles.field}>{rl.prepared}<input name="prepared_name" maxLength={160} defaultValue={q.terms.prepared_name||q.snapshot.prepared_name||""}/></label>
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
