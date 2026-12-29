import {PhotoOnlyPanel} from "../staff/photo-only-panel";
import {SystemAccessPanel} from "../staff/system-access-panel";
import {DashboardAccessPanel} from "../staff/dashboard-access-panel";
import {PagesAccessPanel} from "../staff/pages-access-panel";
import {SettingsAccessPanel} from "../staff/settings-access-panel";
import {NotificationsAccessPanel} from "../staff/notifications-access-panel";
import {InquiriesAccessPanel} from "../staff/inquiries-access-panel";
import {EmailAccessPanel} from "../staff/email-access-panel";
import {RightsWorkspace} from "../staff/rights-workspace";
import {RegistryAccessPanel} from "../staff/registry-access-panel";
import {DocumentAccessPanel} from "../staff/document-access-panel";
import {MachineAccessPanel} from "../staff/machine-access-panel";
import {CustomerAccessPanel} from "../staff/customer-access-panel";
import {QuoteAccessPanel} from "../staff/quote-access-panel";
import {ServiceAccessPanel} from "../staff/service-access-panel";
import {CalendarAccessPanel} from "../staff/calendar-access-panel";
import Image from "next/image";
import {RentalAccessPanel} from "../staff/rental-access-panel";
import {SiteAccessPanel} from "../staff/site-access-panel";
import {RightsPanel} from "../staff/rights-panel";
import staffList from "../staff/staff-list.module.css";
import Link from "next/link";
import type {StaffContext} from "@/lib/admin/access";
import {getAdminPreferences} from "@/lib/admin/preferences-server";
import {formatAdminDate} from "@/lib/admin/preferences-model";
import {parseDossier} from "@/lib/admin/dossier-model";
import {staffRoleLabel,staffStatus} from "@/lib/admin/staff-display";
import {readPage,staffName} from "@/lib/admin/staff-workspace";
import {AdminFrame,Feedback,adminStyles as styles} from "../admin-ui";
import {ProfileFields} from "../staff/staff-dialogs";
import {saveStaffDetails} from "../staff/workspace-actions";
import {PendingButton} from "../staff/pending-button";
import {NormalizedImageForm} from "../ui/normalized-image-form";
import {AccessBadge} from "../ui/access-badge";
import {saveAvatar} from "./avatar-actions";

export type DossierParams=Record<string,string|string[]|undefined>;
type HistoryEvent={event_id:number|string;occurred_at:string;actor_label:string;action_label:string};
const feedback:Record<string,[boolean,string]>={
  details_saved:[true,"Данните на профила са запазени."],avatar_saved:[true,"Профилната снимка е запазена."],avatar_removed:[true,"Профилната снимка е премахната."],
  image_invalid:[false,"Снимката не можа да бъде обработена. Изберете валидно изображение JPG, PNG или WebP."],
  conflict:[false,"Профилът е променен. Проверете актуалните данни и опитайте отново."],
  invalid:[false,"Проверете въведените данни и опитайте отново."],error:[false,"Промяната не е извършена. Опитайте отново."],
  protected:[false,"Профилът е защитен или нямате необходимите права."],last_owner:[false,"Не може да бъде премахнат последният активен собственик."],
  granted:[true,"Ролята е предоставена успешно."],revoked:[true,"Ролята е отнета успешно."],replaced:[true,"Ролята е променена успешно."],
  suspended:[true,"Достъпът е спрян."],restored:[true,"Достъпът е възстановен."]
};
export async function EmployeeDossier({staff,target,params,self}:{staff:StaffContext;target:string;params:DossierParams;self:boolean}){
  const [response,preferences]=await Promise.all([staff.client.rpc("admin_v32_dossier",{p_target:target}),getAdminPreferences()]);
  const dossier=response.error?null:parseDossier(response.data,target);
  const base=self?"/admin/profile":`/admin/staff/${target}`;
  if(!dossier)return <AdminFrame signedIn staff={staff}><h1>Служебен профил</h1><Feedback>Профилът временно не е достъпен или нямате достъп до него.</Feedback>{!self&&<Link href="/admin/staff">Към служители</Link>}</AdminFrame>;
  const {row,details}=dossier;
  const restricted=dossier.restricted||(row.is_system_admin&&!self);
  const name=staffName(row,restricted?undefined:details??undefined);
  const tabs=[{key:"overview",label:"Лични данни"},...(!row.is_system_admin?[{key:"rights",label:"Роли и права"}]:[]),{key:"security",label:"Сигурност"},{key:"history",label:"История"}];
  const tab=tabs.some(t=>t.key===params.tab)?String(params.tab):"overview";
  const pageSize=preferences.pageSize;
  const page=Math.min(readPage(params.page),Math.floor(100000/pageSize)+1);
  const history=tab==="history"&&!restricted?await staff.client.rpc("admin_v33_dossier_history",{p_target:target,p_offset:(page-1)*pageSize,p_limit:pageSize+1}):null;
  const rows=(history?.data??[]) as HistoryEvent[];
  const result=typeof params.result==="string"&&Object.hasOwn(feedback,params.result)?feedback[params.result]:null;
  const hidden=<><input type="hidden" name="userId" value={target}/>{self&&<input type="hidden" name="self" value="true"/>}<input type="hidden" name="returnToDossier" value="true"/></>;
  return <AdminFrame signedIn staff={staff}>
    <div className={styles.staffHeading}><div><h1>{self?"Моят профил":"Служебен профил"}</h1></div>{!self&&<Link className={styles.secondary} href="/admin/staff">← Към служители</Link>}</div>
    {result&&<Feedback ok={result[0]}>{result[1]}</Feedback>}
    <section className={styles.section}>
      <div className={`${styles.dossierHeader} ${staffList.dossierHeader}`}>
        {!restricted&&dossier.avatar?<Image className={styles.dossierAvatar} src={`data:image/webp;base64,${dossier.avatar}`} width={88} height={88} alt="Профилна снимка" unoptimized/>:<div className={styles.dossierAvatarFallback} aria-hidden="true">{(staffName(row,restricted?undefined:details??undefined).trim()[0]??"?").toLocaleUpperCase("bg")}</div>}
        <div><span className={staffList.caption}>Служебен профил</span><h2>{name}</h2>{row.email&&row.email!==name&&<p className={styles.muted}>{row.email}</p>}<p>{row.is_system_admin?"Главен администратор":row.roles.map(staffRoleLabel).join(" · ")||"Без предоставени права"} · {staffStatus(row)}</p>
          <span className={row.online&&!row.disabled_at?styles.staffOnline:styles.staffOffline}>{row.online&&!row.disabled_at?"Онлайн":"Офлайн"}</span>
        </div>
      </div>
      {restricted?<p>Защитен профил. Данните и правата не са достъпни за други служители.</p>:<>
        <nav className={styles.staffTabs} aria-label="Раздели на профила">{tabs.map(t=><Link key={t.key} href={base+"?tab="+t.key} aria-current={tab===t.key?"page":undefined} className={tab===t.key?styles.staffTabActive:undefined}>{t.label}</Link>)}</nav>
        {tab==="overview"&&details&&<div className={styles.dossierGrid}>
          <div><h2>Служебни данни</h2><form action={saveStaffDetails} className={styles.form}>{hidden}<ProfileFields details={details}/><div className={styles.dossierSave}><PendingButton>Запази данните</PendingButton></div></form></div>
          <div><h2>Профилна снимка</h2><p className={styles.muted}>JPG, PNG или WebP до 15 MB. Снимката се намалява автоматично и остава само в администрацията.</p>
            <NormalizedImageForm key={dossier.avatarVersion+":"+String(params.result??"")} kind="avatar" action={saveAvatar}>{hidden}<input type="hidden" name="avatarVersion" value={dossier.avatarVersion}/><input type="hidden" name="operation" value="upload"/></NormalizedImageForm>
            {dossier.avatar&&<form action={saveAvatar} className={styles.form}>{hidden}<input type="hidden" name="avatarVersion" value={dossier.avatarVersion}/><input type="hidden" name="operation" value="remove"/><div className={styles.dossierSave}><PendingButton secondary>Премахни снимката</PendingButton></div></form>}
          </div>
        </div>}
        {tab==="rights"&&!row.is_system_admin&&<>
          <RightsWorkspace initial={["site","rental","calendar","service","quote","customer","machine","document","registry","email","inquiries","notifications","settings","pages","dashboard","system"].find(key=>typeof params[key+"Result"]==="string")??"general"}
            general={<><RightsPanel row={{...row, display_name:name}} self={self}/>
              {!self&&row.roles.length===1&&row.roles[0]==="employee"&&<PhotoOnlyPanel staff={staff} target={target} result={params.photoOnlyResult}/>}</>}
            modules={!self&&staff.roles.includes("owner")&&!row.roles.includes("owner")?[
            {id:"site",label:"Уебсайт",content:<SiteAccessPanel staff={staff} target={target} result={params.siteResult}/>},
            {id:"rental",label:"Запитвания за наем",content:<RentalAccessPanel staff={staff} target={target} result={params.rentalResult}/>},
            {id:"calendar",label:"Наличност и календар",content:<CalendarAccessPanel staff={staff} target={target} result={params.calendarResult}/>},
            {id:"service",label:"Сервизни заявки и поръчки",content:<ServiceAccessPanel staff={staff} target={target} result={params.serviceResult}/>},
            {id:"quote",label:"Клиентски оферти и договори",content:<QuoteAccessPanel staff={staff} target={target} result={params.quoteResult}/>},
            {id:"customer",label:"Клиенти",content:<CustomerAccessPanel staff={staff} target={target} result={params.customerResult}/>},
            {id:"machine",label:"Машини",content:<MachineAccessPanel staff={staff} target={target} result={params.machineResult}/>},
            {id:"document",label:"Документи",content:<DocumentAccessPanel staff={staff} target={target} result={params.documentResult}/>},
            {id:"system",label:"Служители и системна администрация",content:<SystemAccessPanel staff={staff} target={target} result={params.systemResult}/>},
            {id:"dashboard",label:"Табло",content:<DashboardAccessPanel staff={staff} target={target} result={params.dashboardResult}/>},
            {id:"pages",label:"Страници и преводи",content:<PagesAccessPanel staff={staff} target={target} result={params.pagesResult}/>},
            {id:"settings",label:"Настройки",content:<SettingsAccessPanel staff={staff} target={target} result={params.settingsResult}/>},
            {id:"notifications",label:"Работни известия",content:<NotificationsAccessPanel staff={staff} target={target} result={params.notificationsResult}/>},
            {id:"inquiries",label:"Клиентски запитвания",content:<InquiriesAccessPanel staff={staff} target={target} result={params.inquiriesResult}/>},
            {id:"email",label:"Имейл център",content:<EmailAccessPanel staff={staff} target={target} result={params.emailResult}/>},
            {id:"registry",label:"Деловодство",content:<RegistryAccessPanel staff={staff} target={target} result={params.registryResult}/>}
            ]:[]}/>
        </>}
        {tab==="security"&&<>
          <h2>Сигурност на профила</h2><dl className={styles.dossierFacts}>
          <dt>Имейл</dt><dd><AccessBadge state={dossier.emailConfirmed?"yes":"limited"}>{dossier.emailConfirmed?"Потвърден":"Непотвърден"}</AccessBadge></dd>
          <dt>Двустепенна защита</dt><dd><AccessBadge state={dossier.verifiedMfa?"yes":"limited"}>{dossier.verifiedMfa?"Настроена":"Не е настроена"}</AccessBadge></dd>
          <dt>Създаден на</dt><dd>{formatAdminDate(dossier.createdAt,preferences)}</dd>
          <dt>Последно влизане</dt><dd>{formatAdminDate(dossier.lastSignInAt,preferences)}</dd>
          <dt>Достъп</dt><dd><AccessBadge state={row.disabled_at?"no":row.is_system_admin||row.roles.length?"yes":"limited"}>{staffStatus(row)}</AccessBadge></dd></dl>
          {self&&<><p>Текущата сесия е потвърдена с двустепенна защита.</p><Link className={styles.secondary} href="/admin/password/forgot">Смяна на паролата</Link></>}
        </>}
        {tab==="history"&&<>
          <h2>История на служебните действия</h2>
          {history?.error?<Feedback>Историята временно не е достъпна.</Feedback>:!rows.length?<p>Няма записи на тази страница.</p>:<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Дата и час</th><th>Извършил</th><th>Действие</th></tr></thead><tbody>{rows.slice(0,pageSize).map(r=><tr key={r.event_id}><td>{formatAdminDate(r.occurred_at,preferences)}</td><td>{r.actor_label}</td><td>{r.action_label}</td></tr>)}</tbody></table></div>}
          <nav className={styles.pagination} aria-label="Страници">{page>1?<Link href={base+"?tab=history&page="+(page-1)}>← Предишна</Link>:<span/>}<span>Страница {page}</span>{rows.length>pageSize&&page<Math.floor(100000/pageSize)+1?<Link href={base+"?tab=history&page="+(page+1)}>Следваща →</Link>:<span/>}</nav>
        </>}
      </>}
    </section>
  </AdminFrame>;
}
