import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {ConfirmSubmit} from "@/app/admin/ui/confirm-submit";
import {discardMachineDraft} from "./actions";
import ui from "./drafts.module.css";

type DraftRow={id:string;machine_id:string;kind:"machine"|"rental"|"sale";code:string;title:string;review_status:string;updated_at:string;row_version:number};
const kinds={machine:"Машинно досие",rental:"Обява за наем",sale:"Обява за продажба"};
const reviews:Record<string,string>={draft:"Чернова",in_review:"За преглед",approved:"Одобрена",rejected:"Върната за корекция"};
const errors:Record<string,string>={
 conflict:"Записът е променен. Презаредете списъка.",
 rights:"Нямате право да премахнете този защитен запис.",
 blocked:"Записът има публикувани обяви или оперативна история и не може да бъде премахнат.",
 invalid:"Действието не е изпълнено. Проверете записа и опитайте отново."
};
export default async function MachineDrafts({searchParams}:{searchParams:Promise<{kind?:string;review?:string;q?:string;error?:string;discarded?:string;saved?:string}>}){
 const staff=await requireStaffPage("content:draft");
 const query=await searchParams;
 const rows:DraftRow[]=[];
 let failed=false;
 for(let offset=0;;offset+=200){
  const {data,error}=await staff.client.rpc("admin_machine_drafts").range(offset,offset+199);
  if(error){failed=true;break;}
  const batch=(data??[]) as DraftRow[];
  rows.push(...batch);
  if(batch.length<200)break;
 }
 const term=(query.q??"").trim().toLocaleLowerCase("bg");
 const filtered=rows.filter(r=>(!query.kind||query.kind==="all"||r.kind===query.kind)
  &&(!query.review||query.review==="all"||r.review_status===query.review)
  &&(!term||[r.code,r.title].join(" ").toLocaleLowerCase("bg").includes(term)));
 const date=(v:string)=>new Intl.DateTimeFormat("bg-BG",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Sofia"}).format(new Date(v));
 return <AdminFrame signedIn staff={staff}>
  <header className={ui.heading}><div><h1>Чернови</h1><p>Машинни досиета и обяви за наем и продажба, които още не са публикувани.</p></div></header>
  {query.discarded&&<Feedback ok>Черновата е архивирана и е премахната от списъка.</Feedback>}
  {query.saved&&<Feedback ok>Черновата е записана.</Feedback>}
  {query.error&&<Feedback>{errors[query.error]??errors.invalid}</Feedback>}
  {failed?<Feedback>Черновите временно не са достъпни. Проверете миграцията и правата си.</Feedback>:<>
   <form className={ui.filters} method="get">
    <label>Търсене<input className={styles.control} name="q" defaultValue={query.q??""} placeholder="Код или заглавие"/></label>
    <label>Вид<select className={styles.control} name="kind" defaultValue={query.kind??"all"}>
     <option value="all">Всички</option>{Object.entries(kinds).map(([v,l])=><option key={v} value={v}>{l}</option>)}
    </select></label>
    <label>Преглед<select className={styles.control} name="review" defaultValue={query.review??"all"}>
     <option value="all">Всички</option>{Object.entries(reviews).map(([v,l])=><option key={v} value={v}>{l}</option>)}
    </select></label>
    <button className={styles.secondary}>Филтрирай</button>
    <Link className={styles.secondary} href="/admin/workspace/machine-drafts">Изчисти</Link>
   </form>
   <p className={styles.muted}>Показани {filtered.length} от {rows.length} чернови</p>
   <div className={ui.list}>{filtered.map(r=><article className={ui.card} key={r.kind+r.id}>
    <div><span className={ui.kind}>{kinds[r.kind]}</span><h2>{r.title}</h2>
     <p>{r.code} · {reviews[r.review_status]??r.review_status} · {date(r.updated_at)}</p></div>
    <div className={ui.actions}>
     <Link className={styles.secondary} href={r.kind==="machine"?"/admin/workspace/machines/"+r.machine_id:"/admin/workspace/machine-drafts/"+r.id}>Редактирай</Link>
     <Link className={styles.secondary} href={"/admin/workspace/machines/"+r.machine_id+(r.kind==="machine"?"":"?tab="+r.kind)}>Машинно досие</Link>
     <form action={discardMachineDraft}>
      <input type="hidden" name="id" value={r.id}/><input type="hidden" name="kind" value={r.kind}/>
      <input type="hidden" name="version" value={r.row_version}/>
      <ConfirmSubmit className={ui.delete} message={r.kind==="machine"?"Да архивираме ли досието и свързаните му чернови? Публикувани обяви и оперативна история блокират действието.":"Да архивираме ли тази чернова? Записът ще бъде премахнат от списъка."}>Изтрий</ConfirmSubmit>
     </form>
    </div>
   </article>)}</div>
   {!filtered.length&&<p>Няма чернови по избраните филтри.</p>}
  </>}
 </AdminFrame>;
}
