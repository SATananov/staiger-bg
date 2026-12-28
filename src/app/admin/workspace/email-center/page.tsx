import {inquiriesAllowed} from "@/app/admin/staff/inquiries-access-check";
import {emailAllowed,requireEmailAccess} from "@/app/admin/staff/email-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {retryEmail} from "./actions";
export const dynamic="force-dynamic";
type Job={id:string;kind:string;reference:string;audience:string;status:string;attempts:number;updated_at:string;error_code:string|null;can_retry:boolean};
type Enquiry={id:string;number:number;kind:string;payload:Record<string,unknown>;created_at:string;listing_code:string|null};
const status:Record<string,string>={pending:"Изчаква",processing:"Обработва се",accepted:"Приет от услугата",delivered:"Доставен",bounced:"Отказан от получателя",complained:"Сигнал за нежелана поща",failed:"Неуспешен"};
const kinds:Record<string,string>={rental:"Наем",service:"Сервиз",sales:"Продажба",transport:"Транспорт"};
export default async function EmailCenterPage({searchParams}:{searchParams:Promise<{retry?:string}>}){
 const {retry}=await searchParams;
 const staff=await requireStaffPage("customers:manage");
 await requireEmailAccess(staff);
 const [showHistory,showEnquiries,retryAllowed]=await Promise.all([emailAllowed(staff,"history"),emailAllowed(staff,"enquiries"),emailAllowed(staff,"retry")]);
 const showRetry=showHistory&&retryAllowed;
 const canReadEnquiries=showEnquiries&&await inquiriesAllowed(staff,"read");
 const {data,error}=await staff.client.rpc("admin_email_center");
 const result=data as {jobs?:Job[];enquiries?:Enquiry[]}|null;
 return <AdminFrame signedIn staff={staff}><main style={{maxWidth:1100,margin:"0 auto",padding:"24px"}}>
  <nav><Link href="/admin">Администрация</Link> / Имейл център</nav>
  <h1>Имейл център</h1>{retry&&<p role="status">{retry==="ok"?"Известяването е върнато в опашката.":"Повторният опит не е разрешен или е неуспешен."}</p>}<p>Автоматични известия и потвърждения. Показани са последните 100 записа.</p>
  {!showHistory&&!canReadEnquiries&&<p>Нямате достъп до историята или запитванията.</p>}
  {error?<Feedback>Историята не е достъпна. Проверете миграцията.</Feedback>:<>
   {canReadEnquiries&&<section><h2>Продажби и транспорт</h2>
   {!result?.enquiries?.length&&<p>Няма записани запитвания.</p>}
   {result?.enquiries?.map(e=><details key={e.id} style={{padding:12,borderBottom:"1px solid #ccd5de"}}>
    <summary>{kinds[e.kind]} · {e.kind==="sales"?"SAQ-":"TRQ-"}{String(e.number).padStart(6,"0")} · {e.payload.name as string}{e.listing_code?" · "+e.listing_code:""} · {new Date(e.created_at).toLocaleString("bg-BG",{timeZone:"Europe/Sofia"})}</summary>
    <dl>{Object.entries(e.payload).filter(([,v])=>typeof v==="string"&&v!=="").map(([k,v])=><div key={k}><dt>{k}</dt><dd style={{whiteSpace:"pre-wrap"}}>{String(v)}</dd></div>)}</dl>
   </details>)}</section>}
   {showHistory&&<section><h2>История на изпращането</h2>
   {!result?.jobs?.length&&<p>Няма известия.</p>}
   {result?.jobs?.map(j=><article key={j.id} style={{padding:12,borderBottom:"1px solid #ccd5de"}}>
    <strong>{j.reference} · {kinds[j.kind]}</strong>
    <p>{j.audience==="team"?"До екипа":"До клиента"} · {status[j.status]??j.status} · Опити {j.attempts}</p>
    <small>{new Date(j.updated_at).toLocaleString("bg-BG",{timeZone:"Europe/Sofia"})}{j.error_code?" · "+j.error_code:""}</small>
    {showRetry&&j.can_retry&&<form action={retryEmail}><input type="hidden" name="id" value={j.id}/><button type="submit">Повтори при допустим срок</button></form>}
   </article>)}</section>}
  </>}
 </main></AdminFrame>;
}
