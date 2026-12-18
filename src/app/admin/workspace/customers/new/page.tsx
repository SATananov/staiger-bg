import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {translateAdmin} from "@/lib/admin/admin-translations";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {CUSTOMER_PATH,CUSTOMER_PERMISSION,type CustomerAssignee} from "@/lib/admin/customer-model";
import {AdminFrame,Feedback,adminStyles as styles} from "../../../admin-ui";
import {QUOTE_UUID,QUOTE_PATH} from "@/lib/admin/client-quote";
import {CustomerForm} from "../customer-form";

export default async function NewCustomerPage({searchParams}:{searchParams:Promise<{quote?:string;listing?:string}>}){
  const query=await searchParams;
  const quoteFlow=query.quote==="1",quoteListing=QUOTE_UUID.test(query.listing??"")?query.listing!:"";
  const locale=await getAdminLocale();
  const t=(value:string)=>translateAdmin(locale,value);
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const {data,error}=await staff.client.rpc("admin_v40_customer_assignees");
  return <AdminFrame signedIn staff={staff}>
    <div className={styles.staffHeading}><h1>{t("Нов клиент")}</h1><Link className={styles.secondary} href={quoteFlow?QUOTE_PATH+"/new"+(quoteListing?"?listing="+quoteListing:""):CUSTOMER_PATH}>{quoteFlow?({bg:"Назад към офертата",en:"Back to quote",el:"Πίσω στην προσφορά",sr:"Nazad na ponudu"} as const)[locale]:t("← Към клиенти")}</Link></div>
    <section className={styles.section}>{error||!Array.isArray(data)?<Feedback>{t("Формулярът временно не е достъпен. Опитайте отново.")}</Feedback>:<CustomerForm assignees={data as CustomerAssignee[]} quoteFlow={quoteFlow} quoteListing={quoteListing}/>}</section>
  </AdminFrame>;
}
