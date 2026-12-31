import {requireSiteAccess,SiteReadOnly} from "@/app/admin/staff/site-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame} from "@/app/admin/admin-ui";
import {validHoliday} from "@/lib/holiday/model";
import {publishHoliday} from "./actions";
import {HolidayEditor} from "./holiday-editor";
import styles from "./editor.module.css";
export const dynamic="force-dynamic";
export default async function HolidayPage({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await requireStaffPage("content:draft");
 const siteAccess=await requireSiteAccess(staff,"holiday");
 const {data,error}=await staff.client.rpc("admin_site_holiday",{p_action:"read",p_version:null,p_content:null});
 const record=data as {version:number;content:unknown}|null;
 const config=record&&validHoliday(record.content)?record.content:null;
 const result=(await searchParams).result;
 const messages:Record<string,string>={saved:"Празничната визия е публикувана.",invalid:"Проверете датите и поздравите.",conflict:"Настройките са променени от друг служител.",error:"Записът не успя."};
 return <AdminFrame signedIn staff={staff}><div className={styles.wrap}>
 <Link className={styles.link} href="/admin/workspace/pages">← Към страниците</Link>
 <h1>Празнична визия</h1><p>Настройки за целия публичен сайт. Администрацията остава без ефекти.</p>
 {result&&messages[result]&&<p role="status">{messages[result]}</p>}
 {error||!record||!config?<p role="alert">Настройките не са достъпни. Проверете миграцията и правата.</p>:!siteAccess.publish?<SiteReadOnly data={config}/>: 
 <HolidayEditor config={config} version={record.version} action={publishHoliday}/>}
 </div></AdminFrame>;
}
