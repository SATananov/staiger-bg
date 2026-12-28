import Link from "next/link";
import {adminStyles as styles} from "@/app/admin/admin-ui";
import {AdminText} from "@/lib/admin/admin-locale-context";
import ui from "./published-machine-overview.module.css";

type Listing={
 id:string;kind:string;listing_code:string;publication_status:string;review_status:string;
 amount:number|string|null;currency:string|null;price_mode:string|null;price_unit:string|null;
 rental_status:string|null;sale_status:string|null;
};
type Props={
 machineId:string;code:string;model:string|null;manufacturer:string;category:string;condition:string;
 scope:"overview"|"rental"|"sale";listings:Listing[];titles:Record<string,string>;
 canManage:boolean;canEditDraft:boolean;canRevise:boolean;unavailable:boolean;
};
const statusLabels:Record<string,string>={
 unknown:"Без потвърден статус",available:"Налична",reserved:"Резервирана",rented:"Под наем",
 sold:"Продадена",unavailable:"Недостъпна",withdrawn:"Оттеглена"
};
const publication:Record<string,string>={draft:"Чернова",published:"Публикувана",archived:"Архивирана"};
const kindName:Record<string,string>={rental:"Наем",sale:"Продажба"};
function price(l:Listing){
 if(l.price_mode==="on_request")return "По запитване";
 if(l.amount==null||!Number.isFinite(Number(l.amount)))return "Няма посочена цена";
 const n=new Intl.NumberFormat("bg-BG",{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(l.amount));
 return (l.price_mode==="from"?"От ":"")+n+(l.currency?" "+l.currency.trim():"")+(l.price_unit?" / "+l.price_unit:"");
}
export function PublishedMachineOverview({machineId,code,model,manufacturer,category,condition,scope,listings,titles,canManage,canEditDraft,canRevise,unavailable}:Props){
 const base="/admin/workspace/machines/"+machineId;
 const kinds=scope==="overview"?["rental","sale"]:[scope];
 return <section className={ui.overview} aria-label="Преглед на публикуваното досие">
  {scope==="overview"&&<>
   <h2><AdminText text="Данни за машината"/></h2>
   <dl className={ui.facts}>
    {[["Инвентарен номер",code],["Производител",manufacturer],["Модел",model??"Не е посочен"],
      ["Категория",category],["Техническо състояние",condition]].map(([label,value])=>
      <div key={label}><dt><AdminText text={label}/></dt><dd>{value}</dd></div>)}
   </dl>
  </>}
  <div className={ui.cards}>
   {kinds.map(kind=>{
    const listing=listings.find(l=>l.kind===kind);
    const label=kindName[kind];
    const state=kind==="rental"?listing?.rental_status:listing?.sale_status;
    return <article className={ui.card} key={kind}>
     <h3><AdminText text={label}/></h3>
     {unavailable?<p role="status">Данните за обявите не са достъпни.</p>:listing?<>
      <p className={ui.badge}>{publication[listing.publication_status]??listing.publication_status}</p>
      <dl className={ui.details}>
       <div><dt>Код</dt><dd>{listing.listing_code}</dd></div>
       {titles[listing.id]&&<div><dt>Заглавие</dt><dd>{titles[listing.id]}</dd></div>}
       <div><dt>Статус</dt><dd>{statusLabels[state??"unknown"]??state}</dd></div>
       <div><dt>Цена</dt><dd>{price(listing)}</dd></div>
      </dl>
      <div className={ui.actions}>
       {scope==="overview"&&<Link className={styles.secondary} href={base+"?tab="+kind}>Към {kind==="rental"?"наема":"продажбата"}</Link>}
       {listing.publication_status==="draft"&&canEditDraft&&
        <Link className={styles.secondary} href={"/admin/workspace/machine-drafts/"+listing.id}>Редактирай черновата</Link>}
       {listing.publication_status==="published"&&canRevise&&
        <Link className={styles.secondary} href={base+"/revision"}>Редакция на текстовете</Link>}
      </div>
     </>:<><p>Няма обява от този вид.</p>{canManage&&<Link className={styles.secondary} href={base+"?tab=overview#machine-purpose"}><AdminText text="Към предназначението"/></Link>}</>}
    </article>;
   })}
  </div>
  {scope==="overview"&&canRevise&&<div className={ui.revision}>
   <div><strong>Редакция на публикувани текстове</strong>
    <p>Промените се подготвят като чернова. Публикуването се потвърждава от собственик.</p></div>
   <Link className={styles.secondary} href={base+"/revision"}>Отвори редакцията</Link>
  </div>}
  {scope==="overview"&&<p className={ui.note}>Идентичността и техническите данни на публикувана машина остават защитени. Редакцията на текстовете не променя тези полета.</p>}
 </section>;
}
