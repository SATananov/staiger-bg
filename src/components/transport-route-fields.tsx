"use client";
import {useEffect,useRef,useState} from "react";
import type {Locale} from "@/config/locales";
import {countryCodes,findTransportCity,transportCities,type CountryCode} from "@/services/transport-cities";
import styles from "./transport-route-fields.module.css";

const copy={
 bg:{from:"Товарене",to:"Разтоварване",country:"Държава",city:"Град",address:"Точен адрес (по желание)",choose:"Изберете",calculate:"Изчисли разстоянието",distance:"Приблизително пътно разстояние",error:"Разстоянието не е налично. Опитайте отново.",loading:"Изчисляване…",note:"Оценката е между центровете на градовете по автомобилен маршрут. За тежък транспорт маршрутът се уточнява допълнително."},
 en:{from:"Pickup",to:"Delivery",country:"Country",city:"City",address:"Exact address (optional)",choose:"Select",calculate:"Calculate distance",distance:"Approximate road distance",error:"Distance unavailable. Please try again.",loading:"Calculating…",note:"Estimate between city centres by car route. Heavy transport requires a separate route review."},
 el:{from:"Παραλαβή",to:"Παράδοση",country:"Χώρα",city:"Πόλη",address:"Διεύθυνση (προαιρετικά)",choose:"Επιλέξτε",calculate:"Υπολογισμός απόστασης",distance:"Εκτιμώμενη οδική απόσταση",error:"Η απόσταση δεν είναι διαθέσιμη. Δοκιμάστε ξανά.",loading:"Υπολογισμός…",note:"Εκτίμηση μεταξύ κέντρων πόλεων. Η διαδρομή βαρέων μεταφορών χρειάζεται ξεχωριστό έλεγχο."},
 sr:{from:"Utovar",to:"Istovar",country:"Država",city:"Grad",address:"Tačna adresa (opciono)",choose:"Izaberite",calculate:"Izračunaj udaljenost",distance:"Približna drumska udaljenost",error:"Udaljenost nije dostupna. Pokušajte ponovo.",loading:"Računanje…",note:"Procena između centara gradova za automobilski put. Za težak transport ruta se posebno proverava."}
} satisfies Record<Locale,Record<string,string>>;

type Location={country:string;city:string;address:string};
const empty=():Location=>({country:"",city:"",address:""});
export function TransportRouteFields({locale,variant="transport"}:{locale:Locale;variant?:"transport"|"mobile"}){
 const mobileLabels={
  bg:{from:"Начална точка",to:"Обект за посещение"},en:{from:"Departure",to:"Service site"},
  el:{from:"Αναχώρηση",to:"Χώρος επίσκεψης"},sr:{from:"Polazak",to:"Lokacija servisa"}
 }[locale];
 const c=copy[locale];
 const [from,setFrom]=useState<Location>(empty),[to,setTo]=useState<Location>(empty);
 const [km,setKm]=useState<number|null>(null),[status,setStatus]=useState<"idle"|"loading"|"error">("idle");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 const countryNames=new Intl.DisplayNames([locale],{type:"region"});
 const cityName=(country:string,id:string)=>{
  const city=findTransportCity(country,id);
  return city?(locale==="bg"?city.bg:city.name):"";
 };
 const describe=(loc:Location)=>[loc.country?countryNames.of(loc.country):"",cityName(loc.country,loc.city),loc.address.trim()].filter(Boolean).join(", ");
 function reset(){pending.current?.abort();setKm(null);setStatus("idle");}
 function update(side:"from"|"to",key:keyof Location,value:string){
  const setter=side==="from"?setFrom:setTo;
  setter(old=>({...old,[key]:value,...(key==="country"?{city:""}:{})}));
  if(key!=="address")reset();
 }
 async function calculate(){
  pending.current?.abort();
  const controller=new AbortController();pending.current=controller;
  setKm(null);setStatus("loading");
  const query=new URLSearchParams({fromCountry:from.country,fromCity:from.city,toCountry:to.country,toCity:to.city});
  try{
   const response=await fetch("/api/transport-distance?"+query,{signal:controller.signal});
   if(!response.ok)throw new Error("unavailable");
   const data=await response.json() as {km?:number};
   if(typeof data.km!=="number"||!Number.isFinite(data.km)||data.km<0)throw new Error("invalid");
   if(!controller.signal.aborted){setKm(data.km);setStatus("idle");}
  }catch{if(!controller.signal.aborted)setStatus("error");}
 }
 return <div className={styles.planner}>
  {(["from","to"] as const).map(side=>{
   const loc=side==="from"?from:to;
   return <fieldset key={side} className={styles.location}><legend>{variant==="mobile"?mobileLabels[side]:c[side]}</legend>
    <label>{c.country}<select value={loc.country} required onChange={e=>update(side,"country",e.target.value)}>
     <option value="">{c.choose}</option>{countryCodes.map(code=><option key={code} value={code}>{countryNames.of(code)}</option>)}
    </select></label>
    <label>{c.city}<select value={loc.city} required disabled={!loc.country} onChange={e=>update(side,"city",e.target.value)}>
     <option value="">{c.choose}</option>{loc.country&&transportCities[loc.country as CountryCode].map(city=><option key={city.id} value={city.id}>{locale==="bg"?city.bg:city.name}</option>)}
    </select></label>
    <label>{c.address}<input value={loc.address} maxLength={180} onChange={e=>update(side,"address",e.target.value)}/></label>
   </fieldset>;
  })}
  <input type="hidden" name="pickup" value={describe(from)}/>
  <input type="hidden" name="delivery" value={describe(to)}/>
  <input type="hidden" name="distanceInfo" value={km===null?"":c.distance+": "+km+" km"}/>
  <div className={styles.result}>
   <button type="button" className="button button--secondary" disabled={!from.city||!to.city||status==="loading"} onClick={calculate}>{status==="loading"?c.loading:c.calculate}</button>
   <div role="status" aria-live="polite">{km!==null?c.distance+" · "+km+" km":status==="error"?c.error:""}</div>
   <p>{c.note} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></p>
  </div>
 </div>;
}
