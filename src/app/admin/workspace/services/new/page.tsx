import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import {ServiceCreateForm} from "../service-create-form";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {SERVICE_PATH} from "../model";
import {serviceAction} from "../actions";
import {MachineChoice} from "../machine-choice";
import ui from "../service.module.css";
import {ServiceChecklist} from "../service-checklist";

type Customer={id:string;name:string;number:string|number};
type Listing={id:string;listing_code:string;kind:string};
export default async function NewService({searchParams}:{searchParams:Promise<{customer?:string;machine?:string;error?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders","manage");
 const p=await searchParams,c=(p.customer??"").trim().slice(0,100),m=(p.machine??"").replace(/[%_,()]/g," ").trim().slice(0,80);
 const [customers,listings]=await Promise.all([
  staff.client.rpc("admin_v40_customer_list_names",{p_query:c,p_kind:"all",p_status:"active",p_country:"all",p_assignee:"all",p_relationship:"all",p_offset:0,p_limit:51}),
  staff.client.from("listings").select("id,listing_code,kind").eq("publication_status","published").eq("review_status","approved").is("deleted_at",null).ilike("listing_code","%"+m+"%").order("listing_code").limit(50)
 ]);
 const cs=(Array.isArray(customers.data)?customers.data:[]) as Customer[],ls=(listings.data??[]) as Listing[];
 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <header className={ui.header}><div><p className={ui.eyebrow}>Сервиз и профилактика</p><h1>Ново обслужване</h1><p>Изберете машината и опишете необходимите дейности.</p></div><Link className={ui.secondary} href={SERVICE_PATH}>← Към сервиза</Link></header>
  {(p.error||customers.error||listings.error)&&<Feedback>Проверете избраните данни. Ако списъците липсват, обновете страницата.</Feedback>}
  <details className={ui.card}><summary className={ui.serviceSummary}>Търсене в каталозите</summary>
   <form method="get" className={ui.toolbar}><label className={ui.field}>Клиент *<input name="customer" defaultValue={c} placeholder="Име или ЕИК"/></label>
    <label className={ui.field}>Код на машина<input name="machine" defaultValue={m}/></label>
    <button className={ui.secondary}>Търси</button></form>
  </details>
  <section className={ui.guide}><strong>1. Изберете машина · 2. Задайте дейности</strong><span>За собствена машина не е необходим клиент. След създаване отворете досието, за да планирате екипа и периода.</span></section>
  <ServiceCreateForm action={serviceAction}>
   <input type="hidden" name="action" value="create"/>
   <section className={ui.card}><h2>Основни данни</h2><div className={ui.grid}>
    <MachineChoice listings={ls} customers={cs}/>
    <label className={ui.field+" "+ui.full}>Описание на обслужването * (или избрана дейност)<textarea name="symptoms" placeholder="Опишете необходимото обслужване" maxLength={4000}/></label>
   </div></section>
   <details className={ui.card}>
      <summary className={ui.serviceSummary}>Проверки и дейности (по избор)</summary>
      <ServiceChecklist/>
    </details>
   <div className={ui.serviceFormActions}><button className={ui.primary}>Създай сервизно обслужване</button></div>
  </ServiceCreateForm>
 </main></AdminFrame>;
}
