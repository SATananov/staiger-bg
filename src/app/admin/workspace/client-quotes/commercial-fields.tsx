"use client";
import {useEffect,useRef,useState} from "react";
import type {QuoteTerms} from "@/lib/admin/client-quote";
import type {Locale} from "@/config/locales";
import {rentalText} from "@/lib/admin/rental-labels";
import {estimateQuoteTax,rentalBillableUnits} from "@/lib/admin/quote-tax";
import styles from "@/app/admin/admin.module.css";

const words={
 bg:{hint:"Ставката за България е предложена по подразбиране. Проверете приложимия режим за конкретната доставка.",title:"Търговски условия",quantity:"Количество",rate:"Единична цена без ДДС",currency:"Валута",unit:"Единица",transport:"Транспорт без ДДС",tax:"Режим на ДДС",custom:"Друга ставка (%)",vat:"ДДС",net:"Данъчна основа",total:"Общо",valid:"Валидна до",notes:"Условия и бележки",modes:["Изберете режим","България · 20%","Обратно начисляване","Освободена доставка","Нулева ставка","Друга ставка"],units:["Брой","Комплект","Метър","Килограм","Тон","Услуга"]},
 en:{hint:"The Bulgarian rate is a suggestion. Confirm the treatment for this supply.",title:"Commercial terms",quantity:"Quantity",rate:"Unit price excluding VAT",currency:"Currency",unit:"Unit",transport:"Transport excluding VAT",tax:"VAT treatment",custom:"Other rate (%)",vat:"VAT",net:"Tax base",total:"Total",valid:"Valid until",notes:"Terms and notes",modes:["Select treatment","Bulgaria · 20%","Reverse charge","Exempt supply","Zero rate","Other rate"],units:["Item","Set","Metre","Kilogram","Tonne","Service"]},
 el:{hint:"Ο βουλγαρικός συντελεστής είναι πρόταση. Επιβεβαιώστε το καθεστώς της παράδοσης.",title:"Εμπορικοί όροι",quantity:"Ποσότητα",rate:"Τιμή μονάδας χωρίς ΦΠΑ",currency:"Νόμισμα",unit:"Μονάδα",transport:"Μεταφορά χωρίς ΦΠΑ",tax:"Καθεστώς ΦΠΑ",custom:"Άλλος συντελεστής (%)",vat:"ΦΠΑ",net:"Φορολογητέα βάση",total:"Σύνολο",valid:"Ισχύει έως",notes:"Όροι και σημειώσεις",modes:["Επιλέξτε καθεστώς","Βουλγαρία · 20%","Αντίστροφη χρέωση","Απαλλαγή","Μηδενικός συντελεστής","Άλλος συντελεστής"],units:["Τεμάχιο","Σετ","Μέτρο","Κιλό","Τόνος","Υπηρεσία"]},
 sr:{hint:"Bugarska stopa je predlog. Potvrdite režim za ovu isporuku.",title:"Komercijalni uslovi",quantity:"Količina",rate:"Jedinična cena bez PDV",currency:"Valuta",unit:"Jedinica",transport:"Prevoz bez PDV",tax:"PDV režim",custom:"Druga stopa (%)",vat:"PDV",net:"Osnovica",total:"Ukupno",valid:"Važi do",notes:"Uslovi i napomene",modes:["Izaberite režim","Bugarska · 20%","Obrnuto zaduženje","Oslobođeno","Nulta stopa","Druga stopa"],units:["Komad","Komplet","Metar","Kilogram","Tona","Usluga"]}
};
const modes=["unconfirmed","bg_standard","reverse_charge","exempt","zero","custom"] as const;
const units=["item","set","metre","kilogram","tonne","service"] as const;
const currencies=["EUR","BGN","RSD","USD","GBP","CHF"] as const;
export function CommercialFields({terms,country,rental,locale}:{terms:QuoteTerms;country:string;rental:boolean;locale:Locale}){
 const w=words[locale]??words.bg;
 const saved=terms as QuoteTerms & {tax_mode?:string;tax_rate?:string};
 const bg=["bg","bg-bg","българия","bulgaria"].includes((country??"").trim().toLowerCase());
 const [mode,setMode]=useState(saved.tax_mode??(saved.vat?"unconfirmed":bg?"bg_standard":"unconfirmed"));
 const [custom,setCustom]=useState(saved.tax_rate??"");
 const [qty,setQty]=useState(terms.quantity);
 const [rate,setRate]=useState(terms.rate);
 const [transport,setTransport]=useState(terms.transport||"0");
 const [currency,setCurrency]=useState(terms.currency|| (bg?"EUR":""));
 const fieldset=useRef<HTMLFieldSetElement>(null);
 const [billed,setBilled]=useState<number|null>(null);
 const [period,setPeriod]=useState(terms.period??"");
 const rentalLabels=rentalText(({bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const)[locale]);
 const unitLabel=period&&["hour","half_shift","day","week","month","custom"].includes(period)
  ?rentalLabels[period as "hour"|"half_shift"|"day"|"week"|"month"|"custom"]:"";
 useEffect(()=>{
  if(!rental)return;
  const form=fieldset.current?.form??fieldset.current?.closest("form");
  if(!form)return;
  const update=()=>{
   const data=new FormData(form);
   const selected=String(data.get("period")??"");
   setPeriod(selected);
   setBilled(rentalBillableUnits(selected,String(data.get("start")??""),String(data.get("end")??"")));
  };
  update();form.addEventListener("input",update);form.addEventListener("change",update);
  return ()=>{form.removeEventListener("input",update);form.removeEventListener("change",update);};
 },[rental]);
 const plurals={
  bg:{hour:"часа",half_shift:"полусмени",day:"дни",week:"седмици",month:"месеца",custom:"периода"},
  en:{hour:"hours",half_shift:"half-shifts",day:"days",week:"weeks",month:"months",custom:"periods"},
  el:{hour:"ώρες",half_shift:"μισές βάρδιες",day:"ημέρες",week:"εβδομάδες",month:"μήνες",custom:"περίοδοι"},
  sr:{hour:"sati",half_shift:"polusmene",day:"dani",week:"nedelje",month:"meseci",custom:"periodi"}
 };
 const quantityUnit=period&&period in plurals[locale]?plurals[locale][period as keyof typeof plurals.bg]:"";
 const automatic=rental&&(period==="hour"||period==="day");
 const effectiveQty=automatic?(billed===null?"":String(billed)):qty;
 const result=estimateQuoteTax(effectiveQty,rate,transport,mode,custom);
 const fmt=(n:string)=>Number(n).toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2})+" "+currency;
 const unitOptions=[...units] as string[];
 return <fieldset ref={fieldset} className={styles.section}><legend>{w.title}</legend>
  <div className={styles.form}>
   <label className={styles.field}>{rental&&unitLabel?w.quantity+" · "+unitLabel:w.quantity}<input name="quantity" required inputMode="decimal" value={effectiveQty} readOnly={automatic} onChange={e=>setQty(e.target.value.replace(",","."))}/></label>
   {rental&&effectiveQty&&quantityUnit&&<p aria-live="polite">{effectiveQty} {quantityUnit}</p>}
   {automatic&&billed!==null&&<p>{{bg:"Изчислено от периода. Започнат час или 24-часов ден се таксува изцяло.",en:"Calculated from the period. Each started hour or 24-hour day is charged in full.",el:"Κάθε αρχισμένη ώρα ή ημέρα 24 ωρών χρεώνεται ολόκληρη.",sr:"Svaki započeti sat ili dan od 24 sata naplaćuje se u celosti."}[locale]}</p>}
   {rental&&<p className={styles.muted}>{automatic
    ?({bg:"Количеството се изчислява от началото и края.",en:"Quantity is calculated from start and end.",el:"Η ποσότητα υπολογίζεται από την αρχή και το τέλος.",sr:"Količina se računa iz početka i kraja."} as const)[locale]
    :({bg:"Въведете броя на избраните периоди по договорка.",en:"Enter the agreed number of selected periods.",el:"Εισαγάγετε τον συμφωνημένο αριθμό περιόδων.",sr:"Unesite dogovoreni broj perioda."} as const)[locale]}</p>}
   {rental&&<input type="hidden" name="unit" value={period}/>}
   <label className={styles.field}>{w.rate} *<input name="rate" required inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value.replace(",","."))}/></label>
   <label className={styles.field}>{w.currency} *<select name="currency" required value={currency} onChange={e=>setCurrency(e.target.value)}>
    <option value="">—</option>{[...new Set([...currencies,...(currency?[currency]:[])])].map(c=><option key={c} value={c}>{c}</option>)}
   </select></label>
   {!rental&&<label className={styles.field}>{w.unit}<select name="unit" defaultValue={terms.unit||""}>
    <option value="">—</option>{terms.unit&&!unitOptions.includes(terms.unit)&&<option value={terms.unit}>{terms.unit}</option>}
    {units.map((u,i)=><option value={u} key={u}>{w.units[i]}</option>)}
   </select></label>}
   <label className={styles.field}>{w.transport}<input name="transport" required inputMode="decimal" value={transport} onChange={e=>setTransport(e.target.value.replace(",","."))}/></label>
   <label className={styles.field}>{w.tax}<select name="tax_mode" value={mode} onChange={e=>setMode(e.target.value)}>
    {modes.map((m,i)=><option value={m} key={m}>{w.modes[i]}</option>)}
   </select></label>
   {bg&&mode==="bg_standard"&&<p>{w.hint}</p>}
   {mode==="custom"&&<label className={styles.field}>{w.custom}<input name="tax_rate" required inputMode="decimal" value={custom} onChange={e=>setCustom(e.target.value.replace(",","."))}/></label>}
   {mode!=="custom"&&<input type="hidden" name="tax_rate" value=""/>}
   <input type="hidden" name="vat" value={result?.vat??""}/>
   {result&&<div aria-live="polite"><p>{w.net} · {fmt(result.net)}</p>
    {result.vat!==null&&<p>{w.vat} · {fmt(result.vat)}</p>}
    {result.total!==null&&<strong>{w.total} · {fmt(result.total)}</strong>}
   </div>}
   <label className={styles.field}>{w.valid} *<input type="date" name="valid_until" required defaultValue={terms.valid_until}/></label>
   <label className={styles.field}>{w.notes}<textarea name="notes" maxLength={4000} rows={4} defaultValue={terms.notes}/></label>
  </div>
 </fieldset>;
}
