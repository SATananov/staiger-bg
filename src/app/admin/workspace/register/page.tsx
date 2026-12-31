import {formatBulgarianDate} from "@/lib/admin/bulgarian-date";
import {registryAllowed,requireRegistryAccess} from "@/app/admin/staff/registry-access-check";
import { requireStaffPage } from "@/lib/admin/access";
import { hasPermission } from "@/lib/admin/permissions";
import { AdminFrame, Feedback, adminStyles as styles } from "../../admin-ui";
import { createRegisterEntry, updateRegisterEntry } from "./actions";

type Row = { id: string; direction: string; number: string; document_date: string; subject: string; status: string; assigned_to: string | null; assignee: string | null; version: number };
type Assignee = { user_id: string; label: string };
const statuses = [{ value: "new", label: "Нов" }, { value: "processing", label: "В обработка" }, { value: "completed", label: "Приключен" }];
const messages: Record<string,[boolean,string]> = {
  created: [true,"Документът е вписан успешно."],
  updated: [true,"Промените са запазени успешно."],
  duplicate: [false,"Вече има документ с този вид, номер и дата."],
  invalid: [false,"Проверете въведените данни."],
  conflict: [false,"Друг служител е променил записа. Проверете актуалните данни и опитайте отново."],
  error: [false,"Записът не беше запазен. Проверете данните и опитайте отново."],
};
function AssigneeOptions({ assignees, current }: { assignees: Assignee[]; current?: Row }) {
  return <><option value="">Не е възложен</option>{current?.assigned_to && !assignees.some(a=>a.user_id===current.assigned_to) && <option value={current.assigned_to} disabled>{current.assignee || "Недостъпен служител"} (изберете друг)</option>}{assignees.map(a=><option key={a.user_id} value={a.user_id}>{a.label}</option>)}</>;
}
export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage("registry:read");
  await requireRegistryAccess(staff);
  const legacyWrite = hasPermission(staff.roles,"registry:write");
  const [create,assign,status] = await Promise.all([registryAllowed(staff,"create"),registryAllowed(staff,"assign"),registryAllowed(staff,"status")]);
  const canCreate=legacyWrite&&create, canAssign=legacyWrite&&assign, canStatus=legacyWrite&&status;
  const canWrite=canCreate||canAssign||canStatus;
  const [result, assigneeResult, params] = await Promise.all([
    staff.client.rpc("admin_v3_register_list"),
    canAssign ? staff.client.rpc("admin_v3_registry_assignees") : Promise.resolve({ data: [], error: null }),
    searchParams,
  ]);
  const rows = (result.data ?? []) as Row[];
  const assignees = (assigneeResult.data ?? []) as Assignee[];
  const message = typeof params.result === "string" && Object.hasOwn(messages,params.result) ? messages[params.result] : null;
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Sofia",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  return <AdminFrame signedIn staff={staff}>
    <h1>Служебен регистър</h1>
    <p className={styles.muted}>{canWrite ? "Входящи и изходящи документи, възлагане и проследяване." : "Документи, възложени на вас."}</p>
    {message && <Feedback ok={message[0]}>{message[1]}</Feedback>}
    {result.error || assigneeResult.error ? <Feedback>Регистърът временно не е достъпен. Опитайте отново по-късно.</Feedback> : <>
      <section className={styles.section}><h2>{canWrite ? "Последни 200 вписвания" : "Моите документи (последни 200)"}</h2>
      {canCreate && <details className={styles.registryCreate}><summary className={styles.secondary}>Ново вписване</summary><h2>Вписване на документ</h2>
        <form action={createRegisterEntry} className={styles.registryCreateForm}>
          <label className={styles.field}>Вид<select name="direction"><option value="incoming">Входящ</option><option value="outgoing">Изходящ</option></select></label>
          <label className={styles.field}>Номер<input name="number" maxLength={80} required /></label>
          <label className={styles.field}>Дата<input type="text" name="date" defaultValue={formatBulgarianDate(today)} placeholder="дд.мм.гггг" pattern="[0-9]{2}\.[0-9]{2}\.[0-9]{4}" required /></label>
          <label className={styles.field}>Относно<input name="subject" maxLength={300} required /></label>
          {canAssign&&<label className={styles.field}>Възложи на<select name="assigned"><AssigneeOptions assignees={assignees}/></select></label>}
          <button type="submit" className={styles.button}>Впиши документа</button>
        </form></details>}
        {!rows.length ? <p>Няма документи за показване.</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Вид и номер</th><th>Дата</th><th>Относно</th><th>Състояние</th><th>Възложен на</th>{canWrite && <th>Действие</th>}</tr></thead><tbody>
          {rows.map(row=><tr key={row.id}><td>{row.direction==="incoming"?"Входящ":"Изходящ"}<div>{row.number}</div></td><td>{formatBulgarianDate(row.document_date)}</td><td>{row.subject}</td><td>{statuses.find(s=>s.value===row.status)?.label ?? "Неизвестно"}</td><td>{row.assignee || "Не е възложен"}</td>{canWrite && <td><form action={updateRegisterEntry} className={styles.form}><input type="hidden" name="id" value={row.id}/><input type="hidden" name="version" value={row.version}/>
            {!canStatus&&<input type="hidden" name="status" value={row.status}/>}<label className={styles.field}>Състояние<select disabled={!canStatus} name="status" defaultValue={row.status}>{statuses.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
            {!canAssign&&<input type="hidden" name="assigned" value={row.assigned_to??""}/>}<label className={styles.field}>Възложи на<select disabled={!canAssign} name="assigned" defaultValue={row.assigned_to ?? ""}><AssigneeOptions assignees={assignees} current={row}/></select></label>
            <button type="submit" className={styles.secondary}>Запази</button></form></td>}</tr>)}
        </tbody></table></div>}
      </section>

    </>}
  </AdminFrame>;
}
