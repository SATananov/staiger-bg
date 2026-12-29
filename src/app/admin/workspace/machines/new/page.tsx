import {requireMachineAccess} from "@/app/admin/staff/machine-access-check";
import {AdminOption} from "@/lib/admin/admin-option";
import {AdminText} from "@/lib/admin/admin-locale-context";
import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { StatePanel } from "@/app/admin/ui/components";
import { saveMachineDossier } from "../actions";

export default async function NewMachinePage({searchParams}:{searchParams:Promise<{photoBatch?:string}>}) {
  const {photoBatch}=await searchParams;
  const batch=photoBatch&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(photoBatch)?photoBatch:"";
  const staff=await requireStaffPage("content:draft");
 await requireMachineAccess(staff,"create");
  const [{data:categories,error:categoryError},{data:manufacturers,error:manufacturerError},{data:labels}]=await Promise.all([
    staff.client.from("categories").select("id,slug").is("deleted_at",null).eq("is_active",true).order("sort_order").limit(500),
    staff.client.from("manufacturers").select("id,name").order("name").limit(500),
    staff.client.from("category_translations").select("category_id,name").eq("locale","bg-BG"),
  ]);
  const nameById=new Map((labels??[]).map(r=>[r.category_id,r.name]));
  return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}><div className={styles.pageHeading}><div><h1><AdminText text="Нова машина"/></h1><p className={styles.muted}><AdminText text="Създайте досие като чернова. Публикацията остава отделна прегледана стъпка."/></p></div><Link className={styles.secondary} href="/admin/workspace/machines"><AdminText text="Към каталога"/></Link></div>
    {categoryError||manufacturerError||!(categories?.length)?<StatePanel state="unavailable"><AdminText text="Категориите или производителите не са достъпни за създаване на досие."/></StatePanel>:<form action={saveMachineDossier} className={styles.section}>
      {batch&&<><input type="hidden" name="photoBatch" value={batch}/><p className={styles.muted}>След запазване ще се върнете към предложението за снимки.</p></>}
      <div className={styles.grid}><label className={styles.field}><AdminText text="Инвентарен номер"/><input className={styles.control} name="catalogNumber" required maxLength={80}/></label><label className={styles.field}><AdminText text="Заглавие"/><input className={styles.control} name="title" maxLength={240}/></label><label className={styles.field}><AdminText text="Категория"/><select className={styles.control} name="categoryId" required defaultValue=""><AdminOption value="" text="Изберете категория" disabled/>{(categories??[]).map(c=><option key={c.id} value={c.id}>{nameById.get(c.id)??c.slug}</option>)}</select></label><label className={styles.field}><AdminText text="Производител"/><select className={styles.control} name="manufacturerId" defaultValue=""><AdminOption value="" text="Не е посочен"/>{(manufacturers??[]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label className={styles.field}><AdminText text="Модел"/><input className={styles.control} name="model" maxLength={160}/></label>{staff.roles.some(r=>r==="owner"||r==="admin")?<label className={styles.field}><AdminText text="Техническо състояние"/><select className={styles.control} name="condition"><AdminOption value="unknown" text="Неизвестно"/><AdminOption value="operational" text="Работоспособна"/><AdminOption value="maintenance" text="За профилактика / В сервиз"/><AdminOption value="retired" text="Изведена от употреба"/></select></label>:<input type="hidden" name="condition" value="unknown"/>}</div>
      {staff.roles.includes("owner")&&<fieldset className={styles.section}><legend><AdminText text="Поверителен сериен номер"/></legend><label className={styles.field}><AdminText text="Действие"/><select className={styles.control} name="serialAction"><AdminOption value="unchanged" text="Без промяна"/><AdminOption value="replace" text="Задай или замени"/></select></label><label className={styles.field}><AdminText text="Сериен номер"/><input className={styles.control} name="serialNumber" autoComplete="off"/></label></fieldset>}
      <label className={styles.field}><AdminText text="Описание"/><textarea className={styles.control} name="description" maxLength={5000} rows={4}/></label>
      <p className={styles.muted}><AdminText text="Изберете продажба, наем или и двете. След запазване добавете снимките в галерията на досието."/></p>
      <div className={styles.grid}>{(["sale","rental"] as const).map(kind=><fieldset className={styles.section} key={kind}><legend><AdminText text={kind==="sale"?"Продажба":"Под наем"}/></legend><label><input type="checkbox" name={`${kind}Enabled`}/> <AdminText text="Създай чернова за тази оферта"/></label><label className={styles.field}><AdminText text="Код"/><input className={styles.control} name={`${kind}Code`} maxLength={80}/></label><label className={styles.field}><AdminText text="Заглавие"/><input className={styles.control} name={`${kind}Title`} maxLength={240}/></label><label className={styles.field}><AdminText text="Описание"/><textarea className={styles.control} name={`${kind}Description`} maxLength={5000} rows={2}/></label></fieldset>)}</div>
      <div className={styles.actions}><button className={styles.button} name="afterSave" value="gallery"><AdminText text="Запази и добави снимки"/></button> <button className={styles.secondary} name="afterSave" value="draft"><AdminText text="Запази чернова"/></button></div>
    </form>}
  </AdminFrame>;
}

