import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { StatePanel } from "@/app/admin/ui/components";
import { saveMachineDossier } from "../actions";

export default async function NewMachinePage() {
  const staff=await requireStaffPage("content:draft");
  const [{data:categories,error:categoryError},{data:manufacturers,error:manufacturerError},{data:labels}]=await Promise.all([
    staff.client.from("categories").select("id,slug").is("deleted_at",null).eq("is_active",true).order("sort_order").limit(500),
    staff.client.from("manufacturers").select("id,name").order("name").limit(500),
    staff.client.from("category_translations").select("category_id,name").eq("locale","bg-BG"),
  ]);
  const nameById=new Map((labels??[]).map(r=>[r.category_id,r.name]));
  return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}><div className={styles.pageHeading}><div><h1>Нова машина</h1><p className={styles.muted}>Създайте досие като чернова. Публикацията остава отделна прегледана стъпка.</p></div><Link className={styles.secondary} href="/admin/workspace/machines">Към каталога</Link></div>
    {categoryError||manufacturerError||!(categories?.length)?<StatePanel state="unavailable">Категориите или производителите не са достъпни за създаване на досие.</StatePanel>:<form action={saveMachineDossier} className={styles.section}>
      <div className={styles.grid}><label className={styles.field}>Инвентарен номер<input className={styles.control} name="catalogNumber" required maxLength={80}/></label><label className={styles.field}>Заглавие<input className={styles.control} name="title" maxLength={240}/></label><label className={styles.field}>Категория<select className={styles.control} name="categoryId" required defaultValue=""><option value="" disabled>Изберете категория</option>{(categories??[]).map(c=><option key={c.id} value={c.id}>{nameById.get(c.id)??c.slug}</option>)}</select></label><label className={styles.field}>Производител<select className={styles.control} name="manufacturerId" defaultValue=""><option value="">Не е посочен</option>{(manufacturers??[]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label className={styles.field}>Модел<input className={styles.control} name="model" maxLength={160}/></label>{staff.roles.some(r=>r==="owner"||r==="admin")?<label className={styles.field}>Техническо състояние<select className={styles.control} name="condition"><option value="unknown">Неизвестно</option><option value="operational">Работоспособна</option><option value="maintenance">В сервиз</option><option value="retired">Изведена от употреба</option></select></label>:<input type="hidden" name="condition" value="unknown"/>}</div>
      {staff.roles.includes("owner")&&<fieldset className={styles.section}><legend>Поверителен сериен номер</legend><label className={styles.field}>Действие<select className={styles.control} name="serialAction"><option value="unchanged">Без промяна</option><option value="replace">Задай или замени</option></select></label><label className={styles.field}>Сериен номер<input className={styles.control} name="serialNumber" autoComplete="off"/></label></fieldset>}
      <label className={styles.field}>Описание<textarea className={styles.control} name="description" maxLength={5000} rows={4}/></label>
      <div className={styles.grid}>{(["sale","rental"] as const).map(kind=><fieldset className={styles.section} key={kind}><legend>{kind==="sale"?"Продажба":"Под наем"}</legend><label><input type="checkbox" name={`${kind}Enabled`}/> Създай оферта</label><label className={styles.field}>Код<input className={styles.control} name={`${kind}Code`} maxLength={80}/></label><label className={styles.field}>Заглавие<input className={styles.control} name={`${kind}Title`} maxLength={240}/></label><label className={styles.field}>Описание<textarea className={styles.control} name={`${kind}Description`} maxLength={5000} rows={2}/></label></fieldset>)}</div>
      <button className={styles.button}>Запази чернова</button>
    </form>}
  </AdminFrame>;
}
