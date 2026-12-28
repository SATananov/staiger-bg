import {notificationsAllowed,requireNotificationsAccess} from "@/app/admin/staff/notifications-access-check";
import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { parseWorkSummary } from "@/lib/admin/work-summary";
import { AdminFrame, Feedback, adminStyles as styles } from "../admin-ui";

export default async function NotificationsPage(){
  const staff=await requireStaffPage("presence:touch");
  await requireNotificationsAccess(staff);
  const [showRental,showService,showInvites,showDocuments]=await Promise.all([
    notificationsAllowed(staff,"rental"),notificationsAllowed(staff,"service"),
    notificationsAllowed(staff,"invites"),notificationsAllowed(staff,"documents")
  ]);
  const {data,error}=await staff.client.rpc("admin_v31_work_summary");
  const summary=!error&&parseWorkSummary(data);
  const service=showService?await staff.client.rpc("admin_service_requests",{p_action:"summary",p_id:null,p_data:{}}):null;
  const rental=showRental?await staff.client.rpc("admin_rental_requests",{p_action:"summary",p_id:null,p_data:{}}):null;
  const rentalCount=(rental&&!rental.error&&(rental.data as {count?:number}|null)?.count)||0;
  const count=(service&&!service.error&&(service.data as {count?:number}|null)?.count)||0;
  return <AdminFrame signedIn staff={staff}>
    <h1>Работни известия</h1><p className={styles.muted}>Актуални задачи и покани, за които имате права.</p>
    {rentalCount>0&&<section className={styles.section}><Link href="/admin/workspace/rental-requests" className={styles.quickLink}><strong>Запитвания за наем: {rentalCount}</strong><span>Прегледайте входящите запитвания за машини.</span></Link></section>}
    {count>0&&<section className={styles.section}><Link href="/admin/workspace/services/requests" className={styles.quickLink}><strong>Сервизни заявки за обработка: {count}</strong><span>Прегледайте входящите клиентски заявки.</span></Link></section>}
    {!summary?<Feedback>Известията временно не са достъпни.</Feedback>:<section className={styles.section}>
      {(!showInvites||!summary.pendingInvites)&&(!showDocuments||!summary.openDocuments)?(count===0&&rentalCount===0?<p>Няма чакащи задачи.</p>:null):<div className={styles.quickLinks}>
        {showInvites&&summary.pendingInvites!==null&&summary.pendingInvites>0&&<Link href="/admin/staff?tab=invites" className={styles.quickLink}><strong>Чакащи покани: {summary.pendingInvites}</strong><span>Прегледайте неприетите и непотвърдените покани.</span></Link>}
        {showDocuments&&summary.openDocuments!==null&&summary.openDocuments>0&&<Link href="/admin/workspace/register" className={styles.quickLink}><strong>Документи за обработка: {summary.openDocuments}</strong><span>Отворете служебния регистър.</span></Link>}
      </div>}
    </section>}
  </AdminFrame>;
}
