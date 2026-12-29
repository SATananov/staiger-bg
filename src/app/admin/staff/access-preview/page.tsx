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
  const currentSession=params.mode==="current";
  const groups=currentSession?await navigationFor(staff):photoOnly?[{label:"Машини",items:[{label:"Предложения за снимки",href:"/admin/workspace/photo-intake"}]}]:visibleAdminNavigation([role.value]);
  return <AdminFrame signedIn staff={staff}><main className={ui.page}>
    <Link className={ui.back} href="/admin/staff">← Към служителите</Link>
    <header><span className={ui.eyebrow}>СИСТЕМНА АДМИНИСТРАЦИЯ</span><h1>Преглед на достъпа</h1>
      <p>Проверете менюто по роля без създаване на профил или промяна на права.</p></header>
    <section className={ui.panel}>
      <form className={ui.form} method="get">
        <label>Служебна роля<select name="role" defaultValue={role.value}>{roles.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
        <label>Режим<select name="mode" defaultValue={currentSession?"current":photoOnly?"photo":"role"}><option value="role">По роля</option><option value="current">Текущи права</option><option value="photo">Само подаване на снимки</option></select></label>
        <button>Покажи менюто</button>
      </form>
    </section>
    <section className={ui.panel}>
      <h2>{currentSession?"Текущи права":photoOnly?"Само подаване на снимки":role.label}</h2>
      <p className={ui.note}>Ориентировъчен преглед на основното меню. Индивидуалните права, MFA и проверките за конкретни записи се проверяват при реален вход.</p>
      {groups.length===0&&<p>Няма секции в основното меню за тази роля.</p>}
      <div className={ui.groups}>{groups.map(g=><article key={g.label}><h3>{g.label}</h3>
        <ul>{g.items.map(i=><li key={i.href}>{i.label}</li>)}</ul>
      </article>)}</div>
    </section>
  </main></AdminFrame>;
}
