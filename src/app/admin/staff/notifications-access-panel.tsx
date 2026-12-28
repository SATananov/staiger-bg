import type { StaffContext } from "@/lib/admin/access";
import { NOTIFICATIONS_ACCESS_KEYS, NOTIFICATIONS_ACCESS_LABELS } from "./notifications-access-model";
import { saveNotificationsAccess } from "./notifications-access-actions";
import admin from "../admin.module.css";
import styles from "./notifications-access.module.css";

export async function NotificationsAccessPanel({ staff, target, result }: { staff: StaffContext; target: string; result: unknown }) {
  if (!staff.roles.includes("owner") || staff.userId === target) return null;
  const { data, error } = await staff.client.rpc("staff_v18_notifications_get", { p_target: target });
  if (error || !data || typeof data !== "object") return <p role="alert">Индивидуалните ограничения не са достъпни. Проверете миграцията V18.</p>;
  const record = data as { protected?: unknown; denied?: unknown; version?: unknown };
  if (record.protected === true) return null;
  if (record.protected !== false || !Array.isArray(record.denied) ||
      !record.denied.every(key => typeof key === "string" && NOTIFICATIONS_ACCESS_KEYS.includes(key)) ||
      typeof record.version !== "number" || !Number.isSafeInteger(record.version)) {
    return <p role="alert">Данните за ограниченията не могат да бъдат проверени.</p>;
  }
  const denied: string[] = record.denied;
  const messages: Record<string, string> = {
    saved: "Ограниченията са запазени.", conflict: "Профилът е променен. Презаредете и проверете ограниченията.",
    invalid: "Проверете избраните ограничения.", error: "Промяната не е извършена.",
  };
  return <section className={styles.panel}>
    <h2>Индивидуални ограничения · Работни известия</h2>
    <p>Отметнете действията, които да бъдат забранени. Забраната за преглед спира и действията в съответния раздел. Разрешенията продължават да зависят от ролите.</p>
    {typeof result === "string" && Object.hasOwn(messages, result) && <p role="status">{messages[result]}</p>}
    <form action={saveNotificationsAccess} className={styles.form}>
      <input type="hidden" name="target" value={target}/>
      <input type="hidden" name="version" value={record.version}/>
      <div className={styles.groups}>
        <fieldset><legend>Работни известия</legend>
          {NOTIFICATIONS_ACCESS_KEYS.map((key,index) => <label key={key}><input type="checkbox" name="denied" value={key} defaultChecked={denied.includes(key)}/> Забрани · {NOTIFICATIONS_ACCESS_LABELS[index]}</label>)}
        </fieldset>
      </div>
      <button className={admin.button} type="submit">Запази ограниченията</button>
    </form>
  </section>;
}
