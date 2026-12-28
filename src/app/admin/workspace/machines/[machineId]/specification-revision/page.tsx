import {requireMachineAccess} from "@/app/admin/staff/machine-access-check";
import Link from "next/link";
import {ConfirmSubmit} from "@/app/admin/ui/confirm-submit";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,adminStyles as styles} from "@/app/admin/admin-ui";
import {AdminText} from "@/lib/admin/admin-locale-context";
import {MachineSpecificationsForm} from "../../specification-form";
import {finishPublishedSpecRevision} from "../../spec-revision-actions";
import {notFound} from "next/navigation";

export default async function SpecificationRevisionPage({params,searchParams}:{
 params:Promise<{machineId:string}>;searchParams:Promise<{error?:string;saved?:string;discarded?:string}>
}){
 const staff=await requireStaffPage("admin:read");
 await requireMachineAccess(staff);
 const {machineId}=await params; const query=await searchParams;
 const allowed=staff.roles.some(r=>r==="owner"||r==="admin"||r==="editor");
 if(!allowed)return <AdminFrame signedIn staff={staff}><p><AdminText text="Нямате достъп до редакцията."/></p></AdminFrame>;
 const [machineResult,labels,values,draft]=await Promise.all([
  staff.client.from("machines").select("id,catalog_number,category_id,publication_status,deleted_at,row_version").eq("id",machineId).maybeSingle(),
  staff.client.from("specification_definition_translations").select("definition_id,label").eq("locale","bg-BG"),
  staff.client.from("machine_specifications").select("definition_id,text_value,integer_value,decimal_value,boolean_value,enum_value,dimensions_value,value_unit,raw_value,review_status").eq("machine_id",machineId),
  staff.client.rpc("admin_machine_spec_revision",{p_machine_id:machineId})
 ]);
 if(machineResult.error||!machineResult.data)notFound();
 const machine=machineResult.data;
 if(machine.deleted_at||machine.publication_status!=="published")notFound();
 const row=(draft.data as unknown as {base_version:number;draft_version:number;payload:Record<string,unknown>[]}[]|null)?.[0];
 const stale=Boolean(row&&Number(row.base_version)!==Number(machine.row_version));
 // Restrict definitions to the machine category on the server in the query below.
 const {data:categoryDefs,error:categoryError}=await staff.client.from("specification_definitions")
  .select("id,stable_key,value_kind,unit_code,is_required,is_active,sort_order,allowed_values,allowed_units,minimum_value,maximum_value")
  .eq("category_id",machine.category_id).eq("is_active",true).order("sort_order").limit(500);
 const labelMap=new Map((labels.data??[]).map((l:{definition_id:string;label:string})=>[l.definition_id,l.label] as const));
 const shownDefs=(categoryDefs??[]).map((d:{id:string;stable_key:string})=>({...d,label:labelMap.get(d.id)??d.stable_key}));
 type Value=Parameters<typeof MachineSpecificationsForm>[0]["values"][number];
 const merged=new Map<string,Value>((values.data??[]).map((v:Value)=>[v.definition_id,v] as const));
 if(row&&!stale)for(const item of row.payload){
  const id=String(item.definition_id??"");
  const old=merged.get(id);
  const dimensions=item.dimensions_value && typeof item.dimensions_value==="object"
   ? {...old?.dimensions_value,...item.dimensions_value as object}:old?.dimensions_value;
  merged.set(id,{...old,...item,definition_id:id,dimensions_value:dimensions??null} as Value);
 }
 const unavailable=Boolean(machineResult.error||labels.error||values.error||draft.error||categoryError);
 return <AdminFrame signedIn staff={staff}><main>
  <Link className={styles.secondary} href={"/admin/workspace/machines/"+machineId+"?tab=specifications"}><AdminText text="Назад към характеристиките"/></Link>
  <h1><AdminText text="Редакция на характеристики"/> · {machine.catalog_number}</h1>
  <p className={styles.muted}><AdminText text="Черновата не променя публикуваните данни. Собственикът публикува след преглед."/></p>
  {query.saved&&<p role="status"><AdminText text="Черновата е записана."/></p>}
  {query.discarded&&<p role="status"><AdminText text="Черновата е отказана."/></p>}
  {query.error&&<p role="alert"><AdminText text="Промяната не е записана. Проверете стойностите и актуалността на черновата."/></p>}
  {unavailable?<p role="alert"><AdminText text="Данните временно не са достъпни."/></p>:<>
   {stale&&<p role="alert"><AdminText text="Машината е променена след създаването на черновата. Откажете черновата и започнете от актуалните данни."/></p>}
   {!stale&&<MachineSpecificationsForm machineId={machineId} rowVersion={Number(machine.row_version)}
    definitions={shownDefs as unknown as Parameters<typeof MachineSpecificationsForm>[0]["definitions"]}
    values={[...merged.values()]} editable completeness={null} completenessAvailable revision={{draftVersion:Number(row?.draft_version??0)}}/>}
   {row&&<section className={styles.section}>
    <h2><AdminText text="Приключване на черновата"/></h2>
    {!stale&&staff.roles.includes("owner")&&<form action={finishPublishedSpecRevision}>
     <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="draftVersion" value={row.draft_version}/>
     <input type="hidden" name="publish" value="yes"/><ConfirmSubmit className={styles.button} message="Да се публикуват ли запазените характеристики? Незапазените промени няма да бъдат включени."><AdminText text="Публикувай характеристиките"/></ConfirmSubmit>
    </form>}
    <form action={finishPublishedSpecRevision}>
     <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="draftVersion" value={row.draft_version}/>
     <ConfirmSubmit className={styles.secondary} message="Да се изтрие ли черновата? Публикуваните данни ще останат непроменени."><AdminText text="Откажи черновата"/></ConfirmSubmit>
    </form>
   </section>}
  </>}
 </main></AdminFrame>;
}
