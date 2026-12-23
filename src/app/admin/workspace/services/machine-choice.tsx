"use client";
import {useState} from "react";
import {ServiceLocation} from "./service-location";
import Link from "next/link";
import ui from "./service.module.css";
export function MachineChoice({listings,customers}:{listings:{id:string;listing_code:string;kind:string}[];customers:{id:string;name:string;number:string|number}[]}){
 const [mode,setMode]=useState(false);
 const [internal,setInternal]=useState(true);
 const [external,setExternal]=useState(false);
 const useExternal=!internal&&external;
 return <>
  <label className={ui.field}>Вид сервиз<select name="mode" value={mode?"mobile":"workshop"} onChange={e=>setMode(e.target.value==="mobile")}><option value="workshop">Стационарен</option><option value="mobile">Мобилен</option></select></label>
  <label className={ui.field}>Собственост<select name="ownership" value={internal?"internal":"customer"} onChange={e=>setInternal(e.target.value==="internal")}><option value="internal">Собствена машина · STAIGER BG</option><option value="customer">Машина на клиент</option></select></label>
  {internal?<p className={ui.full}>Вътрешно обслужване на машинния парк. Не е необходим клиент.</p>:<>
   <label className={ui.field}>Клиент *<select name="customer_id" required defaultValue=""><option value="" disabled>Изберете клиент</option>{customers.map(x=><option key={x.id} value={x.id}>{x.name} · КЛ-{String(x.number).padStart(6,"0")}</option>)}</select></label>
   <div><Link className={ui.number} href="/admin/workspace/customers/new">+ Нов клиент</Link></div>
   <label className={ui.field+" "+ui.full}>Източник на машината<select value={external?"external":"catalog"} onChange={e=>setExternal(e.target.value==="external")}><option value="catalog">От каталога на STAIGER BG</option><option value="external">Външна машина</option></select></label>
  </>}
  {useExternal?<><input type="hidden" name="listing_id" value=""/><label className={ui.field}>Модел / наименование *<input name="machine_name" required maxLength={160}/></label><label className={ui.field}>Сериен или инвентарен номер *<input name="machine_code" required maxLength={100}/></label></>:
   <label className={ui.field+" "+ui.full}>Машина *<select name="listing_id" required defaultValue=""><option value="" disabled>Изберете машина от каталога</option>{listings.filter(l=>!internal||l.kind==="rental").map(l=><option key={l.id} value={l.id}>{l.listing_code} · {l.kind==="rental"?"Наем":"Продажба"}</option>)}</select></label>}
  <ServiceLocation key={mode?"mobile":"workshop"} mobile={mode} initial=""/>
 </>;
}
