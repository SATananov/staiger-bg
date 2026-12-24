import {AdminText} from "@/lib/admin/admin-locale-context";
import {adminStyles as styles} from "@/app/admin/admin-ui";
import {savePurposeDraft} from "./purpose-actions";

type DraftListing = {
 id:string; kind:string; listing_code:string; row_version:number; publication_status:string;
 amount:number|string|null; currency:string|null; price_mode:string|null; price_unit:string|null; vat_included:boolean|null;
};
export function MachinePurposeDraft({machineId, listing, translation, saved, error}:{
 machineId:string; listing:DraftListing; translation?:{title:string;description:string|null}; saved:boolean; error?:string;
}) {
 return <section className={styles.section}>
  <h2><AdminText text="Редакция на черновата"/></h2>
  <p className={styles.muted}><AdminText text="Промените се записват само в черновата на офертата."/></p>
  {saved && <p role="status"><AdminText text="Черновата е записана."/></p>}
  {error && <p role="alert"><AdminText text="Проверете полетата и презаредете досието при конфликт."/></p>}
  <form action={savePurposeDraft} className={styles.form}>
   <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="listingId" value={listing.id}/>
   <input type="hidden" name="version" value={listing.row_version}/><input type="hidden" name="kind" value={listing.kind}/>
   <div className={styles.grid}>
    <label className={styles.field}><AdminText text="Код"/><input className={styles.control} name="code" required maxLength={80} defaultValue={listing.listing_code}/></label>
    <label className={styles.field}><AdminText text="Заглавие"/><input className={styles.control} name="title" required maxLength={240} defaultValue={translation?.title ?? ""}/></label>
    <label className={styles.field}><AdminText text="Описание"/><textarea className={styles.control} name="description" maxLength={5000} defaultValue={translation?.description ?? ""}/></label>
    <label className={styles.field}><AdminText text="Цена"/><input className={styles.control} name="amount" type="number" min="0" step="0.01" defaultValue={listing.amount ?? ""}/></label>
    <label className={styles.field}><AdminText text="Валута"/><input className={styles.control} name="currency" maxLength={3} pattern="[A-Za-z]{3}" defaultValue={listing.currency?.trim() ?? ""}/></label>
    <label className={styles.field}><AdminText text="Начин на ценообразуване"/><select className={styles.control} name="priceMode" defaultValue={listing.price_mode ?? ""}>
     <option value="">—</option><option value="fixed">Фиксирана цена</option><option value="from">Цена от</option><option value="on_request">По запитване</option>
    </select></label>
    <label className={styles.field}><AdminText text="Единица"/><input className={styles.control} name="priceUnit" maxLength={80} defaultValue={listing.price_unit ?? ""}/></label>
    <label className={styles.field}><AdminText text="ДДС"/><select className={styles.control} name="vat" defaultValue={listing.vat_included == null ? "" : String(listing.vat_included)}>
     <option value="">—</option><option value="true">Включен</option><option value="false">Не е включен</option>
    </select></label>
   </div>
   <button className={styles.button} type="submit"><AdminText text="Запази черновата"/></button>
  </form>
 </section>;
}
