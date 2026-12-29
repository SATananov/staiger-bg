import type {StaffContext} from "@/lib/admin/access";
import {savePhotoOnly} from "./photo-only-actions";
import {adminStyles as styles} from "../admin-ui";
export async function PhotoOnlyPanel({staff,target,result}:{staff:StaffContext;target:string;result:unknown}){
 if(staff.userId===target||!staff.roles.includes("owner"))return null;
 const {data,error}=await staff.client.rpc("staff_photo_only_get",{p_target:target});
 if(error||typeof data!=="boolean")return null;
 return <section className={styles.section}><h2>Само подаване на снимки</h2>
 <p>Ограничава служебния изглед и достъпа до данни. Изисква само роля „Служител“ и отделно разрешение за снимки в „Предложения за снимки“.</p>
 {result==="saved"&&<p role="status">Режимът е запазен.</p>}
 {result==="error"&&<p role="alert">Промяната е отказана. Проверете ролята и правата си.</p>}
 <form action={savePhotoOnly}><input type="hidden" name="target" value={target}/><input type="hidden" name="enabled" value={String(!data)}/>
 <button className={styles.secondary} type="submit">{data?"Изключи режима":"Включи режима само за снимки"}</button></form></section>;
}
