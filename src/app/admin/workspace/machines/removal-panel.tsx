import {removeMachine} from "./removal-actions";
import {ConfirmSubmit} from "@/app/admin/ui/confirm-submit";
import {adminStyles as styles} from "@/app/admin/admin-ui";
export function RemovalPanel({id,version,code,archived,published,error}:{id:string;version:number;code:string;archived:boolean;published:boolean;error?:string}){
 const hidden=<><input type="hidden" name="machineId" value={id}/><input type="hidden" name="rowVersion" value={version}/></>;
 return <section className={styles.section}>
  <h2>Управление на досието</h2>
  {error&&<p role="alert">{error==="linked"?"Има свързани записи или история. Досието е запазено в архива.":error==="conflict"?"Досието е променено. Обновете страницата.":"Действието не завърши. Проверете статуса."}</p>}
  {(!archived&&published||archived)&&<form action={removeMachine}>
   {hidden}<input type="hidden" name="operation" value={archived?"restore":"archive"}/>
   <ConfirmSubmit className={styles.secondary} message={archived?"Да се възстанови ли досието? Публикувана машина отново ще стане видима.":"Да се архивира ли машината и да се скрие от сайта?"}>{archived?"Възстанови машината":"Архивирай машината"}</ConfirmSubmit>
  </form>}
  {archived&&<form action={removeMachine} className={styles.form}>
   {hidden}<input type="hidden" name="operation" value="purge"/>
   <p>Окончателното изтриване е необратимо. При свързана история или документи операцията ще бъде отказана. Файловете в хранилището се запазват.</p>
   <label className={styles.field}>Въведете инвентарен номер {code}<input className={styles.control} name="confirmation" required autoComplete="off"/></label>
   <ConfirmSubmit className={styles.button} message="Да се изтрие ли окончателно това досие?">Окончателно изтрий досието</ConfirmSubmit>
  </form>}
 </section>;
}
