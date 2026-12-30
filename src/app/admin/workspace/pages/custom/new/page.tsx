import Link from "next/link";
import {redirect} from "next/navigation";
import {AdminFrame} from "@/app/admin/admin-ui";
import {requireStaffPage} from "@/lib/admin/access";
import {pagesAllowed,requirePagesAccess} from "@/app/admin/staff/pages-access-check";
import {createPage} from "../actions";
import styles from "../custom.module.css";
export default async function Page({searchParams}:{searchParams:Promise<{error?:string}>}){
 const staff=await requireStaffPage("content:draft");await requirePagesAccess(staff);
 if(!await pagesAllowed(staff,"edit"))redirect("/admin/denied");
 const {error}=await searchParams;
 return <AdminFrame signedIn staff={staff}><div className={styles.editor}>
  <Link href="/admin/workspace/pages/custom">← Нови страници</Link>
  <form action={createPage} className={styles.panel}><h1>Нова страница</h1>
   {error&&<p role="alert">{error==="exists"?"Адресът вече се използва.":error==="invalid"?"Проверете заглавието и адреса.":"Записът не успя."}</p>}
   <label>Заглавие на български<input name="title" required maxLength={100}/></label>
   <label>Адрес<input name="slug" required pattern="[a-z][a-z0-9-]{1,63}" placeholder="например partners"/><small>Латински малки букви, цифри и тире. Адресът остава постоянен.</small></label>
   <button type="submit">Създай чернова</button>
  </form>
 </div></AdminFrame>;
}
