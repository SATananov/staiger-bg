"use client";
import {useState} from "react";
import {transportCities} from "@/services/transport-cities";
import ui from "./service.module.css";

export function ServiceLocation({mobile,initial}:{mobile:boolean;initial:string}){
 const cities=[...transportCities.BG].sort((a,b)=>
  a.bg===b.bg?0:a.bg==="Кърджали"?-1:b.bg==="Кърджали"?1:a.bg.localeCompare(b.bg,"bg"));
 const saved=initial.trim();
 const match=cities.find(c=>saved===c.bg||saved.startsWith(c.bg+", "));
 const [city,setCity]=useState(match?.bg??(saved?"other":""));
 const [address,setAddress]=useState(match?saved.slice(match.bg.length).replace(/^,\s*/,""):"");
 const [custom,setCustom]=useState(!match?saved:"");
 const [stationary,setStationary]=useState(saved||"Кърджали");
 const location=mobile
  ? city==="other"?custom.trim():city+(city&&address.trim()?", "+address.trim():"")
  : stationary.trim();

 return <>
  <input type="hidden" name="location" value={location}/>
  {mobile?<>
   <label className={ui.field}>Град на мобилния сервиз
    <select required value={city} onChange={e=>setCity(e.target.value)}>
     <option value="">Изберете град</option>
     {cities.map(c=><option key={c.id} value={c.bg}>
      {c.bg}{c.bg==="Кърджали"?" · Основна база":""}
     </option>)}
     <option value="other">Друг град / обект</option>
    </select>
   </label>
   {city==="other"?
    <label className={ui.field}>Град / обект
     <input required maxLength={500} value={custom} onChange={e=>setCustom(e.target.value)}/>
    </label>:
    <label className={ui.field}>Адрес / обект
     <input maxLength={300} value={address} onChange={e=>setAddress(e.target.value)}/>
    </label>}
   <p className={ui.full}>Основна сервизна база · Кърджали</p>
  </>:<>
   <label className={ui.field}>Сервизна база
    <input required maxLength={500} value={stationary}
     onChange={e=>setStationary(e.target.value)}/>
   </label>
  </>}
 </>;
}