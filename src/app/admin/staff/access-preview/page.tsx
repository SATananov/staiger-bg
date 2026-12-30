import backStyles from "@/app/admin/admin.module.css";
import Link from "next/link";
import { navigationFor } from "@/lib/admin/navigation-access";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame } from "@/app/admin/admin-ui";
import { visibleAdminNavigation } from "@/lib/admin/phase07-navigation";
import type { StaffRole } from "@/lib/admin/permissions";
import ui from "./preview.module.css";

const roles: {value:StaffRole;label:string}[]=[
  {value:"employee",label:"Служител"},
  {value:"clerk",label:"Деловодител"},
  {value:"editor",label:"Редактор"},
  {value:"admin",label:"Администратор"},
  {value:"owner",label:"Собственик"}
];

export default async function AccessPreview({searchParams}:{searchParams:Promise<{role?:string;mode?:string}>}){
  const staff=await requireStaffPage("staff:manage");
  const params=await searchParams;
  const role=roles.find(r=>r.value===params.role)??roles[0];
  const photoOnly=params.mode==="photo";
  const currentSession=!params.mode || params.mode==="current";
  const groups=currentSession?await navigationFor(staff):photoOnly?[{label:"Машини",items:[{label:"Предложения за снимки",href:"/admin/workspace/photo-intake"}]}]:visibleAdminNavigation([role.value]);
  return <AdminFrame signedIn staff={staff}><main className={ui.page}>
    <Link className={backStyles.secondary} href="/admin/staff">← Към служители</Link>
    <header><span className={ui.eyebrow}>СИСТЕМНА АДМИНИСТРАЦИЯ</span><h1>Преглед на достъпа</h1>
      <p>Проверете менюто по роля без създаване на профил или промяна на права.</p></header>
    <section className={ui.panel}>
      <nav aria-label="Режим на прегледа" className={ui.form}>
        <Link className={ui.back} href="/admin/staff/access-preview?mode=current"
          aria-current={currentSession ? "page" : undefined}>Текущи права</Link>
        <Link className={ui.back} href="/admin/staff/access-preview?mode=role"
          aria-current={!currentSession && !photoOnly ? "page" : undefined}>По роля</Link>
        <Link className={ui.back} href="/admin/staff/access-preview?mode=photo"
          aria-current={photoOnly ? "page" : undefined}>Само подаване на снимки</Link>
      </nav>
      {!currentSession && !photoOnly && (
        <form className={ui.form} method="get">
          <input type="hidden" name="mode" value="role" />
          <label>Служебна роля
            <select name="role" defaultValue={role.value}>
              {roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <button>Покажи менюто</button>
        </form>
      )}
      {currentSession && (
        <div>
          <strong>Влязъл профил</strong>
          <p>{staff.email}</p>
          <p>Роли {staff.roles.map(r => roles.find(item => item.value === r)?.label ?? r).join(", ")}</p>
        </div>
      )}
    </section>
    <section className={ui.panel}>
      <h2>{currentSession?"Текущи права":photoOnly?"Само подаване на снимки":role.label}</h2>
      <p className={ui.note}>{currentSession ? "Менюто е изчислено за текущата сесия с приложените проверки за достъп. Отделните действия и записи имат допълнителни проверки." : "Ориентировъчен преглед на менюто. Индивидуалните права и достъпът до конкретни записи зависят от профила."}</p>
      {groups.length===0&&<p>Няма секции в основното меню за тази роля.</p>}
      <div className={ui.groups}>
        {groups.map(g => (
          <details className={ui.group} key={g.label}>
            <summary>
              <span>{g.label}</span>
              <span className={ui.count}>{g.items.length}</span>
            </summary>
            <ul>
              {g.items.map(i => <li key={i.href}>{i.label}</li>)}
            </ul>
          </details>
        ))}
      </div>
    </section>
  </main></AdminFrame>;
}
