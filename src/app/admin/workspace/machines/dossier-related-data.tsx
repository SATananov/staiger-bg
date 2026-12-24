import css from "./dossier-history-ui.module.css";
import Link from "next/link";
import {adminStyles as styles} from "@/app/admin/admin-ui";
import {AdminText} from "@/lib/admin/admin-locale-context";

type Listing={id:string;kind:string};
type Translation={listing_id:string;locale:string;title:string|null;description:string|null;review_status:string;publication_status:string};
type Event={event_id:number|string;occurred_at:string;action:string;entity_type:string;actor_label?:string|null;changed_columns?:unknown};
const languages=[["bg-BG","Български"],["en-GB","English"],["el-GR","Ελληνски"],["sr-Latn-RS","Сръбски"]] as const;

export function ListingLanguageSummary({machineId,listings,rows,failed,canRevise}:{
 machineId:string;listings:Listing[];rows:Translation[];failed:boolean;canRevise:boolean;
}){
 return <section className={styles.section}>
  <h2><AdminText text="Преводи на обявите"/></h2>
  {failed?<p role="status"><AdminText text="Преводите временно не са достъпни."/></p>:
   !listings.length?<p><AdminText text="Няма свързани обяви."/></p>:listings.map(l=><section className={styles.section} key={l.id}>
    <h3><AdminText text={l.kind==="sale"?"Продажба":"Наем"}/></h3>
    {languages.map(([locale,label])=>{const row=rows.find(x=>x.listing_id===l.id&&x.locale===locale);
      return <details key={locale}><summary>{label} · <AdminText text={row?"Има текст":"Не е попълнен"}/></summary>
       <p><strong>{row?.title||"—"}</strong></p><p>{row?.description||"—"}</p>
      </details>})}
   </section>)}
  {canRevise&&<Link className={styles.secondary} href={`/admin/workspace/machines/${machineId}/revision`}><AdminText text="Редакция на публикувани текстове"/></Link>}
 </section>;
}

const recordedFieldLabels:Record<string,string>={
 catalog_number:"Инвентарен номер",model:"Модел",manufacturer_id:"Производител",
 category_id:"Категория",condition:"Техническо състояние",identity_state:"Идентичност",
 publication_status:"Статус на публикуване",review_status:"Статус на преглед",
 listing_code:"Код на обявата",amount:"Цена",currency:"Валута",price_mode:"Начин на ценообразуване",
 price_unit:"Единица за цена",vat_included:"ДДС",rental_status:"Статус на наема",
 sale_status:"Статус на продажбата",title:"Заглавие",description:"Описание",
 is_main:"Основна снимка",sort_order:"Подредба",value_unit:"Мерна единица",
 text_value:"Текстова стойност",integer_value:"Целочислена стойност",
 decimal_value:"Числова стойност",boolean_value:"Да или не",enum_value:"Избрана стойност",
 dimensions_value:"Размери",deleted_at:"Архивиране"
};
function fieldLabels(e:Event):string[]{
 if(!Array.isArray(e.changed_columns))return [];
 return [...new Set(e.changed_columns.flatMap((v:unknown)=>typeof v==="string"&&Object.hasOwn(recordedFieldLabels,v)?[recordedFieldLabels[v]]:[]))];
}
function isServiceOnly(e:Event):boolean {
 const technical=new Set(["row_version","updated_at","created_at"]);
 return e.action==="update" && Array.isArray(e.changed_columns) &&
   e.changed_columns.length>0 && e.changed_columns.every((field:unknown)=>typeof field==="string"&&technical.has(field));
}
const entities:Record<string,string>={
 machines:"Данни за машината", listings:"Обява", machine_translations:"Текстове на машината",
 listing_translations:"Текстове на обявата", machine_specifications:"Технически характеристики",
 machine_media:"Галерия", machine_documents:"Документи", listing_documents:"Документи на обявата"
};
const actions:Record<string,string>={insert:"Създаване",update:"Промяна",delete:"Изтриване"};
function label(e:Event){
 const entity=entities[e.entity_type.replace(/^public\./,"")];
 const action=actions[e.action.toLowerCase()];
 return {title:action&&entity?entity:"Действие по досието",detail:action??"Записано действие"};
}
function date(value:string){
 const d=new Date(value);
 return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("bg-BG",{timeZone:"Europe/Sofia",dateStyle:"medium",timeStyle:"short"}).format(d);
}
export function DossierEventSummary({rows,failed,allowed}: {rows:Event[];failed:boolean;allowed:boolean}){
 // Group matching records within the same second for display only.
 const groups:{key:string;items:Event[]}[]=[];
 for(const e of rows){
  const key=[e.occurred_at.slice(0,19),e.entity_type,e.action,e.actor_label??"",JSON.stringify(e.changed_columns??[])].join("|");
  const last=groups[groups.length-1];
  if(last?.key===key)last.items.push(e);else groups.push({key,items:[e]});
 }
 const serviceGroups=groups.filter(g=>g.items.every(isServiceOnly));
 const visibleGroups=groups.filter(g=>!g.items.every(isServiceOnly));
 return <details className={css.history}>
  <summary style={{cursor:"pointer",fontWeight:800,fontSize:"1.2rem"}}><AdminText text="История на машината"/></summary>
  {!allowed?<p><AdminText text="Историята е достъпна за администратор и собственик."/></p>:
   failed?<p role="status"><AdminText text="Историята временно не е достъпна."/></p>:
   !groups.length?<p><AdminText text="Няма намерени записани действия за тази машина."/></p>:
   <>{!visibleGroups.length&&<p><AdminText text="Няма записани промени по основните данни в показаните записи."/></p>}
   <ol className={css.timeline}>{visibleGroups.map(group=>{
    const e=group.items[0], text=label(e);
    return <li key={e.event_id} className={css.entry}>
     <span className={css.dot} aria-hidden="true"/>
     <div><strong><AdminText text={text.title}/></strong>
      <p><AdminText text={text.detail}/></p>
      {e.action==="update" && <p><strong><AdminText text="Променени полета"/>:</strong>{" "}
        {fieldLabels(e).length?fieldLabels(e).map((field,index)=><span key={field}>{index>0?", ":""}<AdminText text={field}/></span>):
          <AdminText text="Няма записани разпознаваеми полета"/>}</p>}
      <p><strong><AdminText text="Извършил"/>:</strong>{" "}
       {e.actor_label||<AdminText text="Няма записан или достъпен служител"/>}</p>
      <time dateTime={e.occurred_at}>{date(e.occurred_at)}</time>
      {group.items.length>1&&<details><summary><AdminText text="Свързани записи в същия момент"/></summary>
       <ul>{group.items.map(item=><li key={item.event_id}><AdminText text={label(item).title}/> · <AdminText text={label(item).detail}/></li>)}</ul>
      </details>}
     </div>
    </li>;
   })}</ol></>}
  {allowed&&!failed&&serviceGroups.length>0&&<details>
   <summary><AdminText text="Служебни обновявания"/></summary>
   <ul>{serviceGroups.flatMap(g=>g.items).map(e=><li key={e.event_id}>
    <AdminText text="Служебно обновяване"/> · {date(e.occurred_at)}
    {e.actor_label&&<> · {e.actor_label}</>}
   </li>)}</ul>
  </details>}
 </details>;
}
