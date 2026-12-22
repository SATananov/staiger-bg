import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {quoteUi} from "@/lib/admin/quote-ui";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import {internationalDetail} from "@/lib/admin/customer-international";
import {customerDisplayName,readCustomerNames} from "@/lib/admin/customer-names";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {clientQuoteAction} from "../actions";
import {quoteListingOptions} from "./quote-machine-options";
import {QuoteMachinePicker} from "./quote-machine-picker";
import styles from "./quote-create.module.css";
import {QuoteSection} from "../quote-section";
import workspace from "../quote-workspace.module.css";

type Search={customerId?:string;customer?:string;machine?:string;listing?:string;error?:string};
const extra:Record<string,{en:string;el:string;sr:string}>={
 "Клиент и търсене":{en:"Customer and search",el:"Πελάτης και αναζήτηση",sr:"Klijent i pretraga"},
 "Машина":{en:"Machine",el:"Μηχάνημα",sr:"Mašina"},
 "Документ":{en:"Document",el:"Έγγραφο",sr:"Dokument"},
 "Създай нов клиент":{en:"Create new customer",el:"Δημιουργία πελάτη",sr:"Novi klijent"},
 "Търси":{en:"Search",el:"Αναζήτηση",sr:"Traži"},
 "Назад към клиентските оферти":{en:"Back to customer quotations",el:"Πίσω στις προσφορές",sr:"Nazad na ponude"}
};
export default async function NewQuote({searchParams}:{searchParams:Promise<Search>}){
 const staff=await requireStaffPage("customers:manage");
 const locale=await getAdminLocale();
 const t=(s:string)=>locale!=="bg"&&extra[s]?extra[s][locale]:quoteUi(locale,s);
 const p=await searchParams;
 const selected=QUOTE_UUID.test(p.listing??"")?p.listing!:"";
 const selectedCustomer=QUOTE_UUID.test(p.customerId??"")?p.customerId!:"";
 const cq=(p.customer??"").slice(0,100), mq=(p.machine??"").replace(/[%_,()]/g," ").slice(0,80);
 const listingQuery=()=>staff.client.from("listings").select("id,listing_code,kind,machine_id").eq("publication_status","published").eq("review_status","approved").is("deleted_at",null);
 const [customers,offers,chosen,detail]=await Promise.all([
  staff.client.rpc("admin_v40_customer_list_names",{p_query:cq,p_kind:"all",p_status:"active",p_country:"all",p_assignee:"all",p_relationship:"all",p_offset:0,p_limit:51}),
  listingQuery().ilike("listing_code","%"+mq+"%").order("listing_code").limit(50),
  selected?listingQuery().eq("id",selected).maybeSingle():Promise.resolve({data:null,error:null}),
  selectedCustomer?staff.client.rpc("admin_v40_customer_detail",{p_id:selectedCustomer}):Promise.resolve({data:null,error:null})
 ]);
 const selectedRow=detail.data&&!detail.error?internationalDetail(detail.data):null;
 const cs=Array.isArray(customers.data)?customers.data:[];
 const selectedAvailable=!!selectedRow&&selectedRow.id===selectedCustomer&&!selectedRow.archived;
 const options=selectedAvailable&&!cs.some(c=>c.id===selectedCustomer)?[detail.data,...cs]:cs;
 const listings=offers.data??[];
 const all=chosen.data&&!listings.some(l=>l.id===chosen.data?.id)?[chosen.data,...listings]:listings;
 const machineOptions=await quoteListingOptions(staff.client,all);
 const initial=machineOptions.some(l=>l.id===selected)?selected:"";
 return <AdminFrame signedIn staff={staff}>
  <div className={styles.workspace}>
   <header className={styles.header}><div><h1>{t("Нова клиентска оферта")}</h1></div>
    <Link className={styles.secondary} href={QUOTE_PATH}>{t("Назад към клиентските оферти")}</Link></header>
   {p.error&&<Feedback>{t("Офертата не беше създадена. Проверете избора и опитайте отново.")}</Feedback>}
   {(customers.error||offers.error||chosen.error)&&<Feedback>{t("Данните временно не са достъпни.")}</Feedback>}
   <QuoteSection title={t("Клиент и търсене")} initialOpen={!initial&&!selectedAvailable}>
    <section className={styles.card}>
    <div className={styles.cardHead}><h2>{t("Клиент и търсене")}</h2>
      <Link className={styles.secondary} href={"/admin/workspace/customers/new?quote=1"+(initial?"&listing="+initial:"")}>{t("Създай нов клиент")}</Link></div>
    <form method="get" className={styles.search}>
      <label className={styles.field}>{t("Търси клиент")}<input name="customer" defaultValue={cq} maxLength={100}/></label>
      <label className={styles.field}>{t("Код на оферта")}<input name="machine" defaultValue={mq} maxLength={80}/></label>
      {initial&&<input type="hidden" name="listing" value={initial}/>}
      {selectedCustomer&&<input type="hidden" name="customerId" value={selectedCustomer}/>}
      <button className={styles.secondary} type="submit">{t("Търси")}</button>
    </form>
   </section></QuoteSection>
   <form action={clientQuoteAction} className={styles.editor}>
    <input type="hidden" name="action" value="create"/>
    <QuoteSection title={t("Клиент")} initialOpen><section className={styles.card}>
     <label className={styles.field}>{t("Клиент")}<select name="customer_id" required defaultValue={selectedAvailable?selectedCustomer:""}>
      <option value="" disabled>{t("Изберете клиент")}</option>
      {options.map(c=><option key={c.id} value={c.id}>{customerDisplayName(c.name,readCustomerNames(c),locale)} · КЛ-{String(c.number).padStart(6,"0")}</option>)}
     </select></label>
    </section></QuoteSection>
    <QuoteSection title={t("Машина")} initialOpen={!initial}><section className={styles.card}><h2>{t("Машина")}</h2>
      <QuoteMachinePicker key={initial+"|"+mq} options={machineOptions} selected={initial} locale={locale}/>
    </section></QuoteSection>
    <QuoteSection title={t("Документ")}><section className={styles.card}><h2>{t("Документ")}</h2>
     <label className={styles.field}>{t("Език на документа")}<select name="language" defaultValue="bg-BG">
      <option value="bg-BG">Български</option><option value="en-GB">English</option><option value="el-GR">Ελληνικά</option><option value="sr-Latn-RS">Srpski</option>
     </select></label>
    </section></QuoteSection>
    <div className={styles.saveBar+" "+workspace.saveDock}><button className={styles.primary} type="submit" disabled={!options.length||!machineOptions.length||!!customers.error||!!offers.error||!!chosen.error}>{t("Създай чернова")}</button>
      <Link href={QUOTE_PATH}>{t("Назад към клиентските оферти")}</Link></div>
   </form>
  </div>
 </AdminFrame>;
}
