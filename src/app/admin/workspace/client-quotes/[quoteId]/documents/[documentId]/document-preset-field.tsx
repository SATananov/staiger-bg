"use client";
import {useState} from "react";
import type {Locale} from "@/config/locales";
import ui from "./editor.module.css";

const options={
 fuel:{
  bg:["Пълно","75%","50%","25%","Резерва","Празно","Заряд 100%","Заряд 75%","Заряд 50%","Заряд 25%"],
  en:["Full","75%","50%","25%","Reserve","Empty","Charge 100%","Charge 75%","Charge 50%","Charge 25%"],
  el:["Πλήρες","75%","50%","25%","Ρεζέρβα","Άδειο","Φόρτιση 100%","Φόρτιση 75%","Φόρτιση 50%","Φόρτιση 25%"],
  sr:["Puno","75%","50%","25%","Rezerva","Prazno","Baterija 100%","Baterija 75%","Baterija 50%","Baterija 25%"]
 },
 condition:{
  bg:["Без видими повреди","Следи от употреба","Установени повреди","Необходима е допълнителна проверка"],
  en:["No visible damage","Signs of use","Damage observed","Further inspection required"],
  el:["Χωρίς ορατές ζημιές","Ίχνη χρήσης","Διαπιστώθηκαν ζημιές","Απαιτείται πρόσθετος έλεγχος"],
  sr:["Bez vidljivih oštećenja","Tragovi upotrebe","Utvrđena oštećenja","Potrebna dodatna provera"]
 }
};
const words={
 bg:{choose:"Избери стойност",manual:"Въведи ръчно",value:"Записана стойност"},
 en:{choose:"Select a value",manual:"Enter manually",value:"Value"},
 el:{choose:"Επιλέξτε τιμή",manual:"Χειροκίνητη εισαγωγή",value:"Τιμή"},
 sr:{choose:"Izaberi vrednost",manual:"Unesi ručno",value:"Vrednost"}
};
export function DocumentPresetField({name,label,initial,locale,documentLanguage}:{name:"fuel"|"condition";label:string;initial:string;locale:Locale;documentLanguage:string}){
 const language=(documentLanguage.slice(0,2) in options[name]?documentLanguage.slice(0,2):"bg") as Locale;
 const choices=options[name][language],display=options[name][locale],w=words[locale];
 const [value,setValue]=useState(initial);
 const selected=choices.indexOf(value);
 const [selection,setSelection]=useState(selected>=0?String(selected):initial?"manual":"");
 const manual=(v:string)=>{setValue(v);setSelection("manual");};
 return <div className={ui.preset}>
  <label className={ui.field}><span>{label}</span>
   <select value={selection} onChange={e=>{const v=e.target.value;setSelection(v);if(v==="manual")return;setValue(v===""?"":choices[Number(v)]??"");}}>
    <option value="">{w.choose}</option>
    {choices.map((v,i)=><option key={v} value={i}>{display[i]}</option>)}
    <option value="manual">{w.manual}</option>
   </select>
  </label>
  <label className={ui.field}><span>{w.value}</span>
   {name==="condition"?<textarea name={name} rows={3} maxLength={8000} value={value} onChange={e=>manual(e.target.value)}/>
    :<input name={name} maxLength={8000} value={value} onChange={e=>manual(e.target.value)}/>}
  </label>
 </div>;
}
