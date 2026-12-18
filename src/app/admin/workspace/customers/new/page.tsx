import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {translateAdmin} from "@/lib/admin/admin-translations";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {CUSTOMER_PATH,CUSTOMER_PERMISSION,type CustomerAssignee} from "@/lib/admin/customer-model";
import {AdminFrame,Feedback,adminStyles as styles} from "../../../admin-ui";
import {CustomerForm} from "../customer-form";

export default async function NewCustomerPage(){
  const locale=await getAdminLocale();
  const t=(value:string)=>translateAdmin(locale,value);
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const {data,error}=await staff.client.rpc("admin_v40_customer_assignees");
  return <AdminFrame signedIn staff={staff}>
    <div className={styles.staffHeading}><h1>{t("Нов клиент")}</h1><Link className={styles.secondary} href={CUSTOMER_PATH}>{t("← Към клиенти")}</Link></div>
    <section className={styles.section}>{error||!Array.isArray(data)?<Feedback>{t("Формулярът временно не е достъпен. Опитайте отново.")}</Feedback>:<CustomerForm assignees={data as CustomerAssignee[]}/>}</section>
  </AdminFrame>;
}
