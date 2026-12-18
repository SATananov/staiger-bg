import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {quoteUi} from "@/lib/admin/quote-ui";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import {internationalDetail} from "@/lib/admin/customer-international";
import {customerDisplayName,readCustomerNames} from "@/lib/admin/customer-names";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {clientQuoteAction} from "../actions";

type Search={customerId?:string;customer?:string;machine?:string;listing?:string;error?:string};
export default async function NewQuote({searchParams}:{searchParams:Promise<Search>}){
 const staff=await requireStaffPage("customers:manage");
 const locale=await getAdminLocale();const t=(s:string)=>quoteUi(locale,s);
 const p=await searchParams;const selected=QUOTE_UUID.test(p.listing??"")?p.listing!:"";
 const cq=(p.customer??"").slice(0,100), mq=(p.machine??"").replace(/[%_,()]/g," ").slice(0,80);
 const [customers,offers]=await Promise.all([
  staff.client.rpc("admin_v40_customer_list_names",{p_query:cq,p_kind:"all",p_status:"active",p_country:"all",p_assignee:"all",p_relationship:"all",p_offset:0,p_limit:51}),
  selected?staff.client.from("listings").select("id,listing_code,kind").eq("id",selected).eq("publication_status","published").eq("review_status","approved").is("deleted_at",null).limit(1):
   staff.client.from("listings").select("id,listing_code,kind").eq("publication_status","published").eq("review_status","approved").is("deleted_at",null).ilike("listing_code","%"+mq+"%").order("listing_code").limit(50)
 ]);
 const selectedCustomer=QUOTE_UUID.test(p.customerId??"")?p.customerId!:"";
 const detail=selectedCustomer?await staff.client.rpc("admin_v40_customer_detail",{p_id:selectedCustomer}):null;
 const selectedRow=detail&&!detail.error?internationalDetail(detail.data):null;
 const cs=Array.isArray(customers.data)?customers.data:[];const ls=offers.data??[];
 const selectedAvailable=!!selectedRow&&selectedRow.id===selectedCustomer&&!selectedRow.archived;
 const options=selectedAvailable&&!cs.some(c=>c.id===selectedCustomer)?[detail!.data,...cs]:cs;
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href={QUOTE_PATH}>{t("Назад")}</Link>
  <h1>{t("Нова клиентска оферта")}</h1>
  <p><Link className={styles.secondary} href={"/admin/workspace/customers/new?quote=1"+(selected?"&listing="+selected:"")}>{({bg:"Създай нов клиент",en:"Create new customer",el:"Δημιουργία πελάτη",sr:"Novi klijent"} as const)[locale]}</Link></p>
  {p.error&&<Feedback>{t("Офертата не беше създадена. Проверете избора и опитайте отново.")}</Feedback>}
  <form method="get" className={styles.section}>
    <label className={styles.field}>{t("Търси клиент")}<input name="customer" defaultValue={cq} maxLength={100}/></label>
    {!selected&&<label className={styles.field}>{t("Код на оферта")}<input name="machine" defaultValue={mq} maxLength={80}/></label>}
    {selected&&<input type="hidden" name="listing" value={selected}/>}
    {selectedCustomer&&<input type="hidden" name="customerId" value={selectedCustomer}/>}
    <button className={styles.secondary}>{t("Търси")}</button>
  </form>
  {customers.error||offers.error?<Feedback>{t("Данните временно не са достъпни.")}</Feedback>:
  <form action={clientQuoteAction} className={styles.form}>
    <input type="hidden" name="action" value="create"/>
    <label className={styles.field}>{t("Клиент")}<select name="customer_id" required defaultValue={selectedAvailable?selectedCustomer:""}><option value="" disabled>{t("Изберете клиент")}</option>
     {options.map(c=><option key={c.id} value={c.id}>{customerDisplayName(c.name,readCustomerNames(c),locale)} · КЛ-{String(c.number).padStart(6,"0")}</option>)}
    </select></label>
    <label className={styles.field}>{t("Машина / оферта")}<select name="listing_id" required defaultValue={selected&&ls.length?selected:""}><option value="" disabled>{t("Изберете оферта")}</option>
      {ls.map(l=><option key={l.id} value={l.id}>{l.listing_code} · {l.kind==="rental"?t("Под наем"):t("Продажба")}</option>)}
    </select></label>
    <label className={styles.field}>{t("Език на документа")}<select name="language" defaultValue="bg-BG"><option value="bg-BG">Български</option><option value="en-GB">English</option><option value="el-GR">Ελληνικά</option><option value="sr-Latn-RS">Srpski</option></select></label>
    <button className={styles.button} disabled={!options.length||!ls.length}>{t("Създай чернова")}</button>
  </form>}
 </AdminFrame>;
}
