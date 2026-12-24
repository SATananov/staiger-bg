import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,adminStyles as styles} from "@/app/admin/admin-ui";
import {Feedback} from "@/app/admin/admin-ui";
import {editListingDraft} from "../actions";

export default async function EditDraft({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string}>}){
 const staff=await requireStaffPage("content:draft");
 const {id}=await params; const {error}=await searchParams;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();
 const [{data:l,error:loadError},{data:t,error:textError}]=await Promise.all([
  staff.client.from("listings").select("id,machine_id,kind,listing_code,publication_status,row_version").eq("id",id).is("deleted_at",null).maybeSingle(),
  staff.client.from("listing_translations").select("title,description").eq("listing_id",id).eq("locale","bg-BG").maybeSingle()
 ]);
 if(loadError||textError) return <AdminFrame signedIn staff={staff}><Feedback>Черновата временно не е достъпна.</Feedback></AdminFrame>;
 if(!l||l.publication_status!=="draft") notFound();
 return <AdminFrame signedIn staff={staff}><section className={styles.section}>
  <Link className={styles.secondary} href="/admin/workspace/machine-drafts">Към черновите</Link>
  <h1>Редакция на чернова · {l.listing_code}</h1>
  {error&&<Feedback>Проверете полетата или правата си. При конфликт презаредете черновата.</Feedback>}
  <form action={editListingDraft} className={styles.form}>
   <input type="hidden" name="id" value={l.id}/><input type="hidden" name="version" value={l.row_version}/>
   <label className={styles.field}>Заглавие<input className={styles.control} name="title" required maxLength={240} defaultValue={t?.title??""}/></label>
   <label className={styles.field}>Описание<textarea className={styles.control} name="description" rows={6} maxLength={5000} defaultValue={t?.description??""}/></label>
   <button className={styles.button} type="submit">Запази черновата</button>
  </form>
  <Link className={styles.secondary} href={"/admin/workspace/machines/"+l.machine_id+"?tab="+l.kind}>Отвори машинното досие</Link>
 </section></AdminFrame>;
}
