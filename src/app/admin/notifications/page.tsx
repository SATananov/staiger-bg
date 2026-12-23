import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { parseWorkSummary,summaryCount } from "@/lib/admin/work-summary";
import { AdminFrame, Feedback, adminStyles as styles } from "../admin-ui";

export default async function NotificationsPage(){
  const staff=await requireStaffPage("presence:touch");
  const {data,error}=await staff.client.rpc("admin_v31_work_summary");
  const summary=!error&&parseWorkSummary(data);
  const service=await staff.client.rpc("admin_service_requests",{p_action:"summary",p_id:null,p_data:{}});
  const count=(!service.error&&(service.data as {count?:number}|null)?.count)||0;
  return <AdminFrame signedIn staff={staff}>
    <h1>Работни известия</h1><p className={styles.muted}>Актуални задачи и покани, за които имате права.</p>
    {count>0&&<section className={styles.section}><Link href="/admin/workspace/services/requests" className={styles.quickLink}><strong>Сервизни заявки за обработка: {count}</strong><span>Прегледайте входящите клиентски заявки.</span></Link></section>}
    {!summary?<Feedback>Известията временно не са достъпни.</Feedback>:<section className={styles.section}>
      {summaryCount(summary)===0?(count===0?<p>Няма чакащи задачи.</p>:null):<div className={styles.quickLinks}>
        {summary.pendingInvites!==null&&summary.pendingInvites>0&&<Link href="/admin/staff?tab=invites" className={styles.quickLink}><strong>Чакащи покани: {summary.pendingInvites}</strong><span>Прегледайте неприетите и непотвърдените покани.</span></Link>}
        {summary.openDocuments!==null&&summary.openDocuments>0&&<Link href="/admin/workspace/register" className={styles.quickLink}><strong>Документи за обработка: {summary.openDocuments}</strong><span>Отворете служебния регистър.</span></Link>}
      </div>}
    </section>}
  </AdminFrame>;
}
