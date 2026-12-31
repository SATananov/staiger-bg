import backStyles from "@/app/admin/admin.module.css";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {testEmployeeAction} from "./actions";
import ui from "./directory.module.css";

type Person={id:string;name:string;title:string;department:string;active:boolean};
const titles=["Управител","Мениджър наеми","Координатор наеми","Търговски представител","Флот мениджър","Оператор","Ръководител сервиз","Сервизен техник","Мобилен сервизен техник","Диагностик","Транспортен координатор","Шофьор","Складов отговорник","Административен сътрудник","Счетоводител"];
const departments=["Управление","Наеми","Продажби","Машини","Сервиз","Мобилен сервиз","Транспорт","Склад","Администрация"];
export default async function Directory({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await requireStaffPage("staff:manage");
 const [query,result]=await Promise.all([searchParams,staff.client.rpc("admin_test_employee_directory",{p_action:"list",p_id:null,p_name:null,p_title:null,p_department:null})]);
 const rows=(Array.isArray(result.data)?result.data:[]) as Person[];
 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <Link className={backStyles.secondary} style={{width:"fit-content",justifySelf:"start"}} href="/admin/staff">← Към служители</Link>
  <header className={ui.hero}><span>STAIGER BG · Персонал</span><h1>Тестови служители</h1>
   <p>Профили за изпробване на длъжности и документи. Нямат вход и административни права. Документ с тестов служител не може да бъде приключен.</p></header>
  {query.result==="saved"&&<Feedback ok>Промяната е запазена.</Feedback>}
  {(query.result==="error"||result.error)&&<Feedback>Действието не е изпълнено. Проверете миграцията, правата и въведените данни.</Feedback>}
  <section className={ui.panel}><h2>Нов тестов служител</h2>
   <form action={testEmployeeAction} className={ui.form}>
    <input type="hidden" name="action" value="create"/>
    <label>Име и фамилия<input name="name" required maxLength={100} placeholder="Тестов служител 01"/></label>
    <label>Длъжност<input name="title" list="job-titles" required maxLength={100} placeholder="Изберете или напишете"/></label>
    <label>Отдел<input name="department" list="departments" required maxLength={100} placeholder="Изберете или напишете"/></label>
    <datalist id="job-titles">{titles.map(t=><option key={t} value={t}/>)}</datalist>
    <datalist id="departments">{departments.map(t=><option key={t} value={t}/>)}</datalist>
    <button className={ui.primary}>Добави тестов служител</button>
   </form>
  </section>
  <section className={ui.panel}><h2>Каталог <small>· {rows.length}</small></h2>
   {!result.error&&!rows.length&&<p>Все още няма тестови служители.</p>}
   {rows.map(p=><article className={ui.row} key={p.id}><div><strong>{p.name}</strong><p>{p.title} · {p.department}</p></div>
    <span className={ui.badge}>{p.active?"Активен тест":"Неактивен тест"}</span>
    <form action={testEmployeeAction}><input type="hidden" name="id" value={p.id}/><input type="hidden" name="action" value={p.active?"deactivate":"activate"}/>
     <button className={ui.secondary}>{p.active?"Деактивирай":"Активирай"}</button></form>
   </article>)}
  </section>
 </main></AdminFrame>;
}
