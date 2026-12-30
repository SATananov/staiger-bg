import {InvitationLinkButton} from "./invitation-link-button";
import Link from "next/link";
import staffList from "./staff-list.module.css";
import inviteList from "./invitation-list.module.css";
import {getAdminPreferences} from "@/lib/admin/preferences-server";
import {formatAdminDate} from "@/lib/admin/preferences-model";
import { requireStaffPage } from "@/lib/admin/access";
import { STAFF_ROLE_OPTIONS, staffRoleLabel, staffStatus } from "@/lib/admin/staff-display";
import { filterStaff, invitationState, INVITATION_LABELS, matrixCell, readPage, ROLE_MATRIX, staffName, type StaffRow, type StaffDetails, type InvitationRow } from "@/lib/admin/staff-workspace";
import { AdminFrame, Feedback, adminStyles as styles } from "../admin-ui";
import { InviteDialog, CancelInviteDialog, RoleDialog, StaffDetailsForm, SuspensionDialog } from "./staff-dialogs";

const inviteMessages: Record<string,[boolean,string]> = {
  sent:[true,"Поканата е изпратена. Получателят трябва да потвърди профила си."],
  pending:[false,"Изпращането не е потвърдено. Проверете поканата, преди да изпращате нова."],
  delivery_failed:[false,"Имейлът не беше изпратен. Поканата е отменена. Проверете адреса и дали вече има създаден профил."],
  delivery_unconfirmed:[false,"Изпращането или отмяната на поканата не е потвърдено. Проверете списъка."],
  error:[false,"Поканата не беше създадена. Проверете имейла, ролята и дали вече има активна покана или профил."],
};
const changeMessages: Record<string,[boolean,string]> = {
  granted:[true,"Ролята е предоставена успешно."],
  revoked:[true,"Ролята е отнета успешно."],
  replaced:[true,"Ролята е променена успешно."],
  suspended:[true,"Достъпът на служителя е спрян."],
  restored:[true,"Достъпът на служителя е възстановен."],
  cancelled:[true,"Поканата е отменена успешно."],
  details_saved:[true,"Данните на профила са запазени успешно."],
  conflict:[false,"Профилът е променен от друга сесия. Проверете актуалните данни и опитайте отново."],
  last_owner:[false,"Не може да бъде премахнат последният активен собственик от обикновен собственик."],
  protected:[false,"Профилът е защитен или нямате необходимите права."],
  invalid:[false,"Изберете валидно действие и роля."],
  error:[false,"Промяната не е извършена. Проверете данните и опитайте отново."],
};
type Params=Record<string,string|string[]|undefined>;
const scalar=(value:unknown)=>typeof value==="string"?value:"";
const tabs=[{key:"staff",label:"Служители"},{key:"invites",label:"Покани"},{key:"roles",label:"Роли и права"}] as const;


function Notice({value,messages,role}:{value:unknown;messages:Record<string,[boolean,string]>;role?:unknown}) {
  if(typeof value!=="string"||!Object.hasOwn(messages,value))return null;
  const [ok,msg]=messages[value];
  const known=STAFF_ROLE_OPTIONS.find(r=>r.value===role);
  const specific=known&&value==="granted"?`Ролята „${known.label}“ е предоставена успешно.`:
    known&&value==="revoked"?`Ролята „${known.label}“ е отнета успешно.`:
    known&&value==="replaced"?`Ролята е променена на „${known.label}“ успешно.`:msg;
  return <Feedback ok={ok}>{specific}</Feedback>;
}
function RoleOptions(){return <>{STAFF_ROLE_OPTIONS.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</>;}
function Pagination({page,total,tab,q,role,status,PAGE_SIZE}:{page:number;total:number;tab:string;q:string;role:string;status:string;PAGE_SIZE:number}) {
  const max=Math.max(1,Math.ceil(total/PAGE_SIZE));
  const href=(n:number)=>"/admin/staff?"+new URLSearchParams({tab,q,role,status,page:String(n)}).toString();
  return <nav className={styles.pagination} aria-label="Страници">
    {page>1?<Link href={href(page-1)}>← Предишна</Link>:<span/>}
    <span>{total} записа · Страница {page} от {max}</span>
    {page<max?<Link href={href(page+1)}>Следваща →</Link>:<span/>}
  </nav>;
}

export default async function StaffManagementPage({searchParams}:{searchParams:Promise<Params>}) {
  const access=await requireStaffPage("staff:manage");
  const params=await searchParams;
  const preferences=await getAdminPreferences();
  const PAGE_SIZE=preferences.pageSize;
  const tab=tabs.some(t=>t.key===params.tab)?scalar(params.tab):"staff";
  const q=scalar(params.q).slice(0,120),role=scalar(params.role),status=scalar(params.status);
  const [staffResult,countResult,detailsResult,invitesResult]=await Promise.all([
    access.client.rpc("admin_v3_staff_list"),
    access.client.rpc("admin_v31_invitation_pending_count"),
    tab==="staff"?access.client.rpc("admin_v31_profile_details",{p_user_id:null}):Promise.resolve({data:[],error:null}),
    tab==="invites"?access.client.rpc("admin_v31_invitation_list"):Promise.resolve({data:[],error:null}),
  ]);
  const staff=(staffResult.data??[]) as StaffRow[];
  const invitations=(invitesResult.data??[]) as InvitationRow[];
  const details=new Map(((detailsResult.data??[]) as StaffDetails[]).map(d=>[d.user_id,d]));
  const totalActive=staff.filter(r=>!r.disabled_at&&(r.is_system_admin||r.roles.length>0)).length;
  const online=staff.filter(r=>!r.disabled_at&&r.online).length;
  const suspended=staff.filter(r=>!!r.disabled_at).length;
  const pending=countResult.error?"—":typeof countResult.data==="number"?countResult.data:"—";
  const failed=!!staffResult.error||!!detailsResult.error||!!invitesResult.error||!!countResult.error;
  const filtered=filterStaff(staff,details,q,role,status);
  const filteredInvitations=invitations.filter(i=>(!q||i.email.toLowerCase().includes(q.toLowerCase()))&&(!role||i.requested_role===role)&&(!status||invitationState(i)===status));
  const total=tab==="invites"?filteredInvitations.length:filtered.length;
  const page=Math.min(readPage(params.page),Math.max(1,Math.ceil(total/PAGE_SIZE)));
  const start=(page-1)*PAGE_SIZE;
  const revision=scalar(params.update)+scalar(params.invite)+scalar(params.change);
  return <AdminFrame signedIn staff={{email:access.email,roles:access.roles,isSystemAdmin:!staffResult.error&&staff.some(r=>r.user_id===access.userId&&r.is_system_admin&&!r.disabled_at)}}>
    <div className={styles.staffHeading}>
      <div><h1>Служители</h1><p className={styles.muted}>Управление на профилите, поканите и служебния достъп.</p></div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}><Link href="/admin/staff/test-directory" style={{display:"inline-flex",alignItems:"center",padding:"10px 14px",border:"1px solid #bdcbd5",borderRadius:9,color:"#164467",fontWeight:650,textDecoration:"none"}}>Тестови служители</Link>{!failed&&<InviteDialog key={"invite-"+revision}/>}</div>
    </div>
    <div className={styles.staffMetrics}>
      <div><span>Активни профили</span><strong>{staffResult.error?"—":totalActive}</strong></div>
      <div><span>Онлайн</span><strong className={styles.staffOnlineNumber}>{staffResult.error?"—":online}</strong></div>
      <div><span>Чакащи покани</span><strong>{pending}</strong></div>
      <div><span>Спрени профили</span><strong>{staffResult.error?"—":suspended}</strong></div>
    </div>
    <Notice value={params.invite} messages={inviteMessages}/>
    <Notice value={params.change} messages={changeMessages} role={params.roleChanged}/>
    {failed?<Feedback>Данните временно не са достъпни. Опитайте отново по-късно.</Feedback>:<section className={styles.section}>
      <nav className={styles.staffTabs} aria-label="Служители">
        {tabs.map(t=><Link key={t.key} href={"/admin/staff?tab="+t.key} aria-current={tab===t.key?"page":undefined} className={tab===t.key?styles.staffTabActive:undefined}>{t.label}{t.key==="invites"?` (${pending})`:""}</Link>)}
        <Link href="/admin/audit">История</Link>
      </nav>
      {tab!=="roles"&&<form method="get" className={styles.staffFilters}>
        <input type="hidden" name="tab" value={tab}/>
        <label className={styles.field}>Търсене<input type="search" name="q" defaultValue={q} maxLength={120} placeholder={tab==="staff"?"Име, имейл или длъжност":"Имейл"}/></label>
        <label className={styles.field}>Роля<select name="role" defaultValue={role}><option value="">Всички роли</option><RoleOptions/></select></label>
        <label className={styles.field}>Състояние<select name="status" defaultValue={status}><option value="">Всички</option>
          {tab==="staff"?<><option value="active">Активни</option><option value="online">Онлайн</option><option value="suspended">Спрени</option><option value="unassigned">Без права</option></>:<><option value="sent">Очакват приемане</option><option value="preparing">Непотвърдени</option><option value="accepted">Приети</option><option value="expired">Изтекли</option><option value="cancelled">Отменени</option></>}
        </select></label>
        <button type="submit" className={styles.secondary}>Търси</button>
        {(q||role||status)&&<Link href={"/admin/staff?tab="+tab} className={styles.secondary}>Изчисти</Link>}
      </form>}
      {tab==="staff"&&<>
        {filtered.length===0?<p className={styles.muted}>Няма профили за избраните критерии.</p>:<div className={styles.staffList}>
          {filtered.slice(start,start+PAGE_SIZE).map(row=>{
            const info=details.get(row.user_id);
            return <article className={staffList.row} key={row.user_id}>
              <div className={staffList.identity}><span className={staffList.initials} aria-hidden="true">{staffName(row,info).trim().split(/\s+/).slice(0,2).map(part=>part[0]??"").join("").toLocaleUpperCase("bg")||"?"}</span><div className={staffList.person}><div className={styles.staffPerson}><strong>{row.is_system_admin?staffName(row,info):<Link className={styles.dossierLink} href={`/admin/staff/${row.user_id}`}>{staffName(row,info)}</Link>}</strong>{row.email&&row.email!==staffName(row,info)&&<span>{row.email}</span>}{!row.is_system_admin&&info?.job_title&&<span>{info.job_title}</span>}</div></div></div>
              <div><span className={staffList.caption}>Роли</span><div className={styles.staffRoles}>{row.is_system_admin?<strong>Главен администратор</strong>:row.roles.length?row.roles.map(r=><span key={r} className={styles.staffRolePill}>{staffRoleLabel(r)}</span>):<span className={styles.muted}>Без предоставени права</span>}</div></div>
              <div><span className={staffList.caption}>Състояние</span><div className={styles.staffState}><span className={row.disabled_at?styles.staffStopped:styles.staffStateBadge}>{staffStatus(row)}</span><span className={row.online&& !row.disabled_at?styles.staffOnline:styles.staffOffline}>{row.online&&!row.disabled_at?"Онлайн":"Офлайн"}</span></div></div>
              {row.is_system_admin ? <strong>Защитен профил</strong> : <div className={staffList.actions}><Link className={styles.secondary} href={`/admin/staff/${row.user_id}`}>Отвори досие</Link><Link className={styles.secondary} href={`/admin/staff/${row.user_id}/access-preview`}>Преглед на правата</Link><details className={styles.staffRowActions} key={row.user_id+revision}>
                <summary>Действия</summary>
                {row.user_id===access.userId&&<p className={styles.muted}>Това е вашият текущ профил. Промяната на ролите може да ограничи достъпа ви.</p>}
                <div className={styles.staffActionGrid}>
                  <StaffDetailsForm row={row} details={info}/>
                  <RoleDialog row={row}/>
                  <SuspensionDialog row={row}/>
                </div>
                {info?.work_phone&&<p className={styles.muted}>Служебен телефон: {info.work_phone}</p>}
              </details></div>}
            </article>;
          })}
        </div>}
        <Pagination page={page} total={total} tab={tab} q={q} role={role} status={status} PAGE_SIZE={PAGE_SIZE}/>
      </>}
      {tab==="invites"&&<>
        <h2>Покани за служители</h2>
        {filteredInvitations.length===0?<p className={styles.muted}>Няма покани за избраните критерии.</p>:<div className={inviteList.list}>
          {filteredInvitations.slice(start,start+PAGE_SIZE).map(invite=>{
            const state=invitationState(invite);
            return <article className={inviteList.row} key={invite.invitation_id+revision}>
              <div><span className={inviteList.caption}>Получател</span><strong className={inviteList.email}>{invite.email}</strong></div>
              <div><span className={inviteList.caption}>Роля</span><span className={styles.staffRolePill}>{staffRoleLabel(invite.requested_role)}</span></div>
              <div><span className={inviteList.caption}>Състояние</span><span className={`${inviteList.badge} ${state==="accepted"?inviteList.accepted:state==="sent"||state==="preparing"?inviteList.pending:inviteList.inactive}`}>{INVITATION_LABELS[state]}</span></div>
              <div><span className={inviteList.caption}>Срок до</span><span>{formatAdminDate(invite.expires_at,preferences)}</span></div>
              <div className={inviteList.actions}>
                {state==="sent"&&<InvitationLinkButton id={invite.invitation_id} email={invite.email}/>}
                {(state==="sent"||state==="preparing")&&<CancelInviteDialog id={invite.invitation_id} email={invite.email}/>}
                {state!=="sent"&&state!=="preparing"&&<span className={styles.muted}>Няма активни действия</span>}
              </div>
            </article>;
          })}
        </div>}
        <p className={styles.muted}>Действията са достъпни според състоянието на поканата. За служебни промени вижте и „История“.</p>
        <Pagination page={page} total={total} tab={tab} q={q} role={role} status={status} PAGE_SIZE={PAGE_SIZE}/>
      </>}
      {tab==="roles"&&<>
        <h2>Служебни роли</h2>
        <div className={styles.tableWrap} role="region" aria-label="Матрица на служебните роли" tabIndex={0}><table className={styles.table}><thead><tr><th>Право</th>{STAFF_ROLE_OPTIONS.map(r=><th key={r.value}>{r.label}</th>)}</tr></thead><tbody>
          {ROLE_MATRIX.map(p=><tr key={p.permission}><th scope="row">{p.label}</th>{STAFF_ROLE_OPTIONS.map(r=><td key={r.value}>{matrixCell(r.value,p.permission)}</td>)}</tr>)}
        </tbody></table></div><p className={styles.muted}>При повече от една служебна роля правата се обединяват. Отделни действия могат да изискват допълнителна проверка.</p>
      </>}
    </section>}
  </AdminFrame>;
}
