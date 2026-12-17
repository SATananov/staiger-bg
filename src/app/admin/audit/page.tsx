import Link from "next/link";
import {getAdminPreferences} from "@/lib/admin/preferences-server";
import {formatAdminDate} from "@/lib/admin/preferences-model";
import { requireStaffPage } from "@/lib/admin/access";
import { readPage } from "@/lib/admin/staff-workspace";
import { AdminFrame, Feedback, adminStyles as styles } from "../admin-ui";

type EventRow={event_id:number|string;occurred_at:string;actor_label:string;action_label:string;target_label:string};

export default async function AuditHistoryPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const staff=await requireStaffPage("staff:manage");
  const query=await searchParams;
  const preferences=await getAdminPreferences();
  const limit=preferences.pageSize;
  const page=Math.min(readPage(query.page),Math.floor(100000/limit)+1);
  const {data,error}=await staff.client.rpc("admin_v31_audit_list",{p_offset:(page-1)*limit,p_limit:limit+1});
  const rows=(data??[]) as EventRow[];
  return <AdminFrame signedIn staff={staff}>
    <div className={styles.staffHeading}><div><h1>История на служебните действия</h1><p className={styles.muted}>Промени по служители, покани и служебния регистър.</p></div><Link className={styles.secondary} href="/admin/staff">Към служители</Link></div>
    {error?<Feedback>Историята временно не е достъпна. Опитайте отново по-късно.</Feedback>:<section className={styles.section}>
      {!rows.length?<p>Няма записи на тази страница.</p>:<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Дата и час</th><th>Извършил</th><th>Действие</th><th>Профил / запис</th></tr></thead><tbody>
      {rows.slice(0,limit).map(r=><tr key={r.event_id}><td>{formatAdminDate(r.occurred_at,preferences)}</td><td>{r.actor_label}</td><td>{r.action_label}</td><td>{r.target_label}</td></tr>)}
      </tbody></table></div>}
      <nav className={styles.pagination} aria-label="Страници">{page>1?<Link href={"/admin/audit?page="+(page-1)}>← Предишна</Link>:<span/>}<span>Страница {page}</span>{rows.length>limit&&page<Math.floor(100000/limit)+1?<Link href={"/admin/audit?page="+(page+1)}>Следваща →</Link>:<span/>}</nav>
    </section>}
  </AdminFrame>;
}
