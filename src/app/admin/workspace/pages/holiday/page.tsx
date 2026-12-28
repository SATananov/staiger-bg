import {requireSiteAccess,SiteReadOnly} from "@/app/admin/staff/site-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame} from "@/app/admin/admin-ui";
import {locales,localeNames} from "@/config/locales";
import {validHoliday} from "@/lib/holiday/model";
import {WinterArt} from "@/components/holiday/holiday-visual";
import {publishHoliday} from "./actions";
import styles from "./editor.module.css";
export const dynamic="force-dynamic";
export default async function HolidayPage({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await requireStaffPage("content:draft");
 const siteAccess=await requireSiteAccess(staff,"holiday");
 const canPublish=siteAccess.publish;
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
 <form action={publishHoliday} className={styles.form}>
 <input type="hidden" name="version" value={record.version}/>
 <div className={styles.preview}><div><small>ПРЕГЛЕД · BG</small><h2>{config.greeting.bg}</h2><p>{config.message.bg}</p></div><div><WinterArt santa={config.santa}/></div></div>
 <fieldset><legend>Период и ефекти</legend>
 <div className={styles.grid}><label>От<input type="date" name="start" defaultValue={config.start} required/></label>
 <label>До включително<input type="date" name="end" defaultValue={config.end} required/></label></div>
 {([["enabled","Включи празничната визия"],["snow","Сняг във всички секции"],["santa","Дядо Коледа на началната страница"],["fireworks","Фойерверки от 31 декември до 2 януари"]] as const).map(([k,label])=><label className={styles.check} key={k}><input type="checkbox" name={k} defaultChecked={config[k]}/>{label}</label>)}
 </fieldset>
 <h2>Поздрави</h2>
 {locales.map(l=><details key={l} open={l==="bg"}><summary>{localeNames[l]}</summary>
 <label>Поздрав<input name={"greeting."+l} defaultValue={config.greeting[l]} maxLength={250} required/></label>
 <label>Съобщение<textarea name={"message."+l} defaultValue={config.message[l]} maxLength={250} rows={2} required/></label>
 </details>)}
 <p>Промените се публикуват веднага след запис. Датите са по часовата зона на София.</p>
 {canPublish&&<button className={styles.primary}>Публикувай настройките</button>}
 </form>}
 </div></AdminFrame>;
}
