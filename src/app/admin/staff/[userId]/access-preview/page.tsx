import backStyles from "@/app/admin/admin.module.css";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { UUID, parseDossier } from "@/lib/admin/dossier-model";
import { staffRoleLabel, staffStatus } from "@/lib/admin/staff-display";
import { AdminFrame } from "@/app/admin/admin-ui";
import { MACHINE_ACCESS_KEYS, MACHINE_ACCESS_LABELS } from "../../machine-access-model";
import { RENTAL_ACCESS_KEYS, RENTAL_ACCESS_LABELS } from "../../rental-access-model";
import { CALENDAR_ACCESS_KEYS, CALENDAR_ACCESS_LABELS } from "../../calendar-access-model";
import { SERVICE_ACCESS_KEYS, SERVICE_ACCESS_LABELS } from "../../service-access-model";
import { QUOTE_ACCESS_KEYS, QUOTE_ACCESS_LABELS } from "../../quote-access-model";
import { CUSTOMER_ACCESS_KEYS, CUSTOMER_ACCESS_LABELS } from "../../customer-access-model";
import { DOCUMENT_ACCESS_KEYS, DOCUMENT_ACCESS_LABELS } from "../../document-access-model";
import { REGISTRY_ACCESS_KEYS, REGISTRY_ACCESS_LABELS } from "../../registry-access-model";
import { EMAIL_ACCESS_KEYS, EMAIL_ACCESS_LABELS } from "../../email-access-model";
import { INQUIRIES_ACCESS_KEYS, INQUIRIES_ACCESS_LABELS } from "../../inquiries-access-model";
import { NOTIFICATIONS_ACCESS_KEYS, NOTIFICATIONS_ACCESS_LABELS } from "../../notifications-access-model";
import { SETTINGS_ACCESS_KEYS, SETTINGS_ACCESS_LABELS } from "../../settings-access-model";
import { PAGES_ACCESS_KEYS, PAGES_ACCESS_LABELS } from "../../pages-access-model";
import { DASHBOARD_ACCESS_KEYS, DASHBOARD_ACCESS_LABELS } from "../../dashboard-access-model";
import { SYSTEM_ACCESS_KEYS, SYSTEM_ACCESS_LABELS } from "../../system-access-model";
import { SITE_ACCESS_KEYS, SITE_ACCESS_GROUPS, SITE_ACTION_LABELS } from "../../site-access-model";
import ui from "@/app/admin/staff/access-preview/preview.module.css";

const siteLabels = SITE_ACCESS_GROUPS.flatMap(g =>
  g.actions.map(action => `${g.label} · ${SITE_ACTION_LABELS[action]}`)
);

const modules = [
  ["Уебсайт", "staff_v6_site_get", SITE_ACCESS_KEYS, siteLabels],
  ["Запитвания за наем", "staff_v7_rental_get", RENTAL_ACCESS_KEYS, RENTAL_ACCESS_LABELS],
  ["Наличност и календар", "staff_v8_calendar_get", CALENDAR_ACCESS_KEYS, CALENDAR_ACCESS_LABELS],
  ["Сервиз", "staff_v9_service_get", SERVICE_ACCESS_KEYS, SERVICE_ACCESS_LABELS],
  ["Клиентски оферти", "staff_v10_quote_get", QUOTE_ACCESS_KEYS, QUOTE_ACCESS_LABELS],
  ["Клиенти", "staff_v11_customer_get", CUSTOMER_ACCESS_KEYS, CUSTOMER_ACCESS_LABELS],
  ["Машини", "staff_v12_machine_get", MACHINE_ACCESS_KEYS, MACHINE_ACCESS_LABELS],
  ["Документи", "staff_v13_document_get", DOCUMENT_ACCESS_KEYS, DOCUMENT_ACCESS_LABELS],
  ["Деловодство", "staff_v14_registry_get", REGISTRY_ACCESS_KEYS, REGISTRY_ACCESS_LABELS],
  ["Имейл център", "staff_v16_email_get", EMAIL_ACCESS_KEYS, EMAIL_ACCESS_LABELS],
  ["Клиентски запитвания", "staff_v17_inquiries_get", INQUIRIES_ACCESS_KEYS, INQUIRIES_ACCESS_LABELS],
  ["Известия", "staff_v18_notifications_get", NOTIFICATIONS_ACCESS_KEYS, NOTIFICATIONS_ACCESS_LABELS],
  ["Настройки", "staff_v19_settings_get", SETTINGS_ACCESS_KEYS, SETTINGS_ACCESS_LABELS],
  ["Страници и преводи", "staff_v20_pages_get", PAGES_ACCESS_KEYS, PAGES_ACCESS_LABELS],
  ["Табло", "staff_v21_dashboard_get", DASHBOARD_ACCESS_KEYS, DASHBOARD_ACCESS_LABELS],
  ["Служители", "staff_v22_staff_get", SYSTEM_ACCESS_KEYS, SYSTEM_ACCESS_LABELS],
] as const;

export const dynamic = "force-dynamic";

export default async function ProfileAccessPreview({
  params
}: {
  params: Promise<{userId: string}>
}) {
  const staff = await requireStaffPage("staff:manage");
  const { userId } = await params;
  if (!UUID.test(userId)) notFound();

  const permission = await staff.client.rpc("staff_v22_staff_check", {p_key:"staff.read"});
  if (permission.error || permission.data !== true) redirect("/admin/denied");

  const response = await staff.client.rpc("admin_v32_dossier", {p_target:userId});
  const dossier = response.error ? null : parseDossier(response.data, userId);
  if (!dossier || dossier.restricted || dossier.row.is_system_admin) {
    return <AdminFrame signedIn staff={staff}>
      <h1>Преглед на правата</h1>
      <p>Профилът е защитен или данните не са достъпни.</p>
      <Link href="/admin/staff">Към служителите</Link>
    </AdminFrame>;
  }

  const records = await Promise.all(modules.map(async ([label, fn, keys, labels]) => {
    try {
      const result = await staff.client.rpc(fn, {p_target:userId});
      const data = result.data as {protected?:unknown;denied?:unknown} | null;
      if (result.error || !data || data.protected !== false || !Array.isArray(data.denied) ||
          !data.denied.every(k => typeof k === "string" && (keys as readonly string[]).includes(k))) {
        return {label, state:"unavailable", restrictions:[] as string[]};
      }
      const denied = new Set<string>(data.denied);
      return {
        label,
        state:"ready",
        restrictions:keys.flatMap((key, index) => denied.has(key) ? [labels[index] ?? key] : [])
      };
    } catch {
      return {label, state:"unavailable", restrictions:[] as string[]};
    }
  }));

  const row = dossier.row;
  return <AdminFrame signedIn staff={staff}>
    <main className={ui.page}>
      
      <header>
        <span className={ui.eyebrow}>СЛУЖЕБЕН ДОСТЪП</span>
        <div className={ui.headingRow}><h1>Преглед на правата</h1><Link className={backStyles.secondary} href="/admin/staff">← Към служители</Link></div>
      </header>
      <section className={ui.panel}>
        <h2>{row.display_name || row.email || "Служебен профил"}</h2>
        {row.email && row.display_name && row.email !== row.display_name && <p>{row.email}</p>}
        <p>Роли · {row.roles.map(staffRoleLabel).join(", ") || "Без роли"}</p>
        <p>Състояние · {staffStatus(row)}</p>
        <Link className={ui.dossierButton} href={`/admin/staff/${userId}`}>Отвори досието →</Link>
      </section>
      <section className={ui.panel}>
        <h2>Индивидуални ограничения</h2>
        
        <div className={ui.groups}>
          {records.map(record => <details className={ui.group} key={record.label}>
            <summary>
              <span>{record.label}</span>
              <span className={ui.count}>{record.state !== "ready" ? "—" : record.restrictions.length}</span>
            </summary>
            {record.state !== "ready" ? <p>Защитени или недостъпни данни.</p> :
              record.restrictions.length === 0 ? <p>Няма записани индивидуални забрани.</p> :
              <ul>{record.restrictions.map(label => <li key={label}>{label}</li>)}</ul>}
          </details>)}
        </div>
      </section>
    </main>
  </AdminFrame>;
}