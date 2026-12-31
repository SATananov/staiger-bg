"use client";
import {useRef,useState,type InputHTMLAttributes} from "react";
import {formatBulgarianDate,parseBulgarianDate} from "@/lib/admin/bulgarian-date";
import ui from "./bulgarian-date-input.module.css";

type Props=Omit<InputHTMLAttributes<HTMLInputElement>,"type"|"onChange"|"value"|"defaultValue"> & {
 value?:string;defaultValue?:string;onChange?:(event:{target:{value:string}})=>void;
};
export function BulgarianDateInput({value,defaultValue="",onChange,name,min,max,required,disabled,readOnly,...rest}:Props){
 const [draft,setDraft]=useState(()=>({source:value,iso:value??defaultValue,text:formatBulgarianDate(value??defaultValue)}));
 const picker=useRef<HTMLInputElement>(null),field=useRef<HTMLInputElement>(null);
 if(value!==undefined&&value!==draft.source){
  setDraft({source:value,iso:value,text:formatBulgarianDate(value)});
 }
 const {iso,text}=draft;
 function update(next:string){

  const parsed=next===""?"":parseBulgarianDate(next);
  const valid=parsed!==null&&(!parsed||(!min||parsed>=String(min))&&(!max||parsed<=String(max)));
  field.current?.setCustomValidity(valid?"":"Въведете валидна дата във формат дд.мм.гггг в допустимия период.");
  setDraft({source:value,iso:valid?parsed!:iso,text:next});
  if(valid)onChange?.({target:{value:parsed!}});
 }
 function selectDate(next:string){
  if(!next)return;
  setDraft({source:value,iso:next,text:formatBulgarianDate(next)});field.current?.setCustomValidity("");
  onChange?.({target:{value:next}});
 }
 return <span className={ui.wrap}>
  <input {...rest} ref={field} type="text" inputMode="numeric" placeholder="дд.мм.гггг" pattern="[0-9]{2}\.[0-9]{2}\.[0-9]{4}"
   value={text} required={required} disabled={disabled} readOnly={readOnly} onChange={e=>update(e.target.value)}/>
  {name&&<input type="hidden" name={name} value={iso} disabled={disabled} form={rest.form}/>}
  {!readOnly&&<><button type="button" className={ui.pick} disabled={disabled} aria-label="Избери дата от календара" onClick={()=>{try{picker.current?.showPicker();}catch{field.current?.focus();}}}>▦</button>
   <input ref={picker} className={ui.native} type="date" tabIndex={-1} aria-hidden="true" value={iso} min={min} max={max} disabled={disabled} onChange={e=>selectDate(e.target.value)}/></>}
 </span>;
}
