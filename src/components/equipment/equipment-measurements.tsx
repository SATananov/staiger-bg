"use client";
import {useState} from "react";
import type {Locale} from "@/config/locales";
import styles from "./equipment-measurements.module.css";

const copy={
 bg:{equipment:"Вид техника",choose:"Изберете",types:["Ножична платформа","Стрелови подемник","Автовишка","Телескопичен товарач","Строителна машина","Автомобил","Друго"],weight:"Тегло",length:"Дължина",width:"Ширина",height:"Височина",unit:"Мерна единица"},
 en:{equipment:"Equipment type",choose:"Select",types:["Scissor lift","Boom lift","Truck-mounted platform","Telehandler","Construction machine","Vehicle","Other"],weight:"Weight",length:"Length",width:"Width",height:"Height",unit:"Unit"},
 el:{equipment:"Τύπος εξοπλισμού",choose:"Επιλέξτε",types:["Ψαλιδωτή πλατφόρμα","Τηλεσκοπική πλατφόρμα","Καλαθοφόρο","Τηλεσκοπικός φορτωτής","Κατασκευαστικό μηχάνημα","Όχημα","Άλλο"],weight:"Βάρος",length:"Μήκος",width:"Πλάτος",height:"Ύψος",unit:"Μονάδα"},
 sr:{equipment:"Vrsta opreme",choose:"Izaberite",types:["Makazasta platforma","Teleskopska platforma","Kamionska platforma","Teleskopski utovarivač","Građevinska mašina","Vozilo","Drugo"],weight:"Težina",length:"Dužina",width:"Širina",height:"Visina",unit:"Jedinica"}
} satisfies Record<Locale,{equipment:string;choose:string;types:string[];weight:string;length:string;width:string;height:string;unit:string}>;

const otherLabel={bg:"Уточнете вида",en:"Specify type",el:"Διευκρινίστε τον τύπο",sr:"Navedite vrstu"} as const;
export function EquipmentTypeField({locale,name}:{locale:Locale;name:string}){
 const c=copy[locale];
 const [selected,setSelected]=useState(""),[detail,setDetail]=useState("");
 const other=selected===c.types[c.types.length-1];
 return <div className={styles.label}><label className={styles.label}>{c.equipment}<select required value={selected} onChange={e=>setSelected(e.target.value)}>
  <option value="">{c.choose}</option>{c.types.map(type=><option key={type} value={type}>{type}</option>)}
 </select></label>
 {other&&<label className={styles.label}>{otherLabel[locale]}<input required maxLength={180} value={detail} onChange={e=>setDetail(e.target.value)}/></label>}
 <input type="hidden" name={name} value={other?selected+": "+detail.trim():selected}/>
 </div>;
}

export function CargoMeasurements({locale}:{locale:Locale}){
 const c=copy[locale];
 const [weight,setWeight]=useState(""),[weightUnit,setWeightUnit]=useState("t");
 const [length,setLength]=useState(""),[width,setWidth]=useState(""),[height,setHeight]=useState(""),[unit,setUnit]=useState("m");
 return <div className={styles.measurements}>
  <fieldset className={styles.group}><legend>{c.weight}</legend><div className={styles.pair}>
   <label className={styles.label}>{c.weight}<input type="number" min="0.001" step="any" required value={weight} onChange={e=>setWeight(e.target.value)}/></label>
   <label className={styles.label}>{c.unit}<select value={weightUnit} onChange={e=>setWeightUnit(e.target.value)}><option value="t">t</option><option value="kg">kg</option></select></label>
  </div></fieldset>
  <fieldset className={styles.group}><legend>{c.length} × {c.width} × {c.height}</legend><div className={styles.dimensions}>
   {([{label:c.length,value:length,set:setLength},{label:c.width,value:width,set:setWidth},{label:c.height,value:height,set:setHeight}]).map(field=><label key={field.label} className={styles.label}>{field.label}<input type="number" min="0.001" step="any" required value={field.value} onChange={e=>field.set(e.target.value)}/></label>)}
   <label className={styles.label}>{c.unit}<select value={unit} onChange={e=>setUnit(e.target.value)}><option value="m">m</option><option value="cm">cm</option><option value="mm">mm</option></select></label>
  </div></fieldset>
  <input type="hidden" name="weight" value={weight+" "+weightUnit}/>
  <input type="hidden" name="dimensions" value={[length,width,height].join(" × ")+" "+unit}/>
 </div>;
}
