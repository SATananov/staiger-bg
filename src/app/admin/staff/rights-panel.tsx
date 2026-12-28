import { ROLE_MATRIX, type StaffRow } from "@/lib/admin/staff-workspace";
import { effectivePermission } from "@/lib/admin/dossier-model";
import { staffRoleLabel } from "@/lib/admin/staff-display";
import type { AdminPermission } from "@/lib/admin/permissions";
import { AccessBadge } from "../ui/access-badge";
import { RoleDialog, SuspensionDialog } from "./staff-dialogs";
import styles from "./staff-rights.module.css";

const groups: readonly { title: string; permissions: readonly AdminPermission[] }[] = [
  { title: "Съдържание и каталог", permissions: ["admin:read", "content:draft", "content:publish", "media:manage"] },
  { title: "Клиенти и деловодство", permissions: ["customers:manage", "registry:read", "registry:write"] },
  { title: "Администрация и документи", permissions: ["staff:manage", "documents:owner"] },
  { title: "Личен профил", permissions: ["presence:touch"] },
];

export function RightsPanel({ row, self }: { row: StaffRow; self: boolean }) {
  return <section className={styles.panel} aria-label="Роли и права">
    <div className={styles.summary}>
      <div>
        <h2>Роли и достъп</h2>
        <p>Текущи роли</p>
        <div className={styles.roles}>
          {row.roles.length ? row.roles.map(role => <span key={role}>{staffRoleLabel(role)}</span>) : <span>Без предоставени роли</span>}
        </div>
      </div>
      <div className={styles.actions}>
        {!self && <><RoleDialog row={row} returnToDossier/><SuspensionDialog row={row} returnToDossier/></>}
      </div>
    </div>
    <p className={styles.note}>Показан е достъпът според ролите и състоянието на профила. При няколко роли разрешенията се обединяват. Отделни действия имат допълнителни проверки.</p>
    <div className={styles.groups}>
      {groups.map(group => <section key={group.title} className={styles.group}>
        <h3>{group.title}</h3>
        <ul>{group.permissions.map(permission => {
          const label = ROLE_MATRIX.find(item => item.permission === permission)?.label ?? permission;
          const access = effectivePermission(row.roles, permission, !!row.disabled_at);
          return <li key={permission}>
            <span>{label}</span>
            <AccessBadge state={access === "Да" ? "yes" : access === "Не" ? "no" : "limited"}>
              {access === "Да" ? "Разрешено" : access === "Не" ? "Забранено" : access}
            </AccessBadge>
          </li>;
        })}</ul>
      </section>)}
    </div>
  </section>;
}
