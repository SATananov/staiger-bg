export const listingUuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export type RentalRequest={listingId:string;start:string;end:string;name:string;phone:string;email:string;
 country:string;city:string;address:string;transport:boolean;operator:boolean;notes:string;locale:string};
export function validDay(value:string):boolean{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+"T12:00:00Z");
 return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function parseRentalRequest(value:unknown):RentalRequest|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const r=value as Record<string,unknown>;
 const limits={country:100,listingId:36,start:10,end:10,name:160,phone:40,email:254,city:100,address:300,notes:4000,locale:2} as const;
 const fields={} as Record<keyof typeof limits,string>;
 for(const k of Object.keys(limits) as (keyof typeof limits)[]){
  if(k==="country"&&r[k]===undefined){fields[k]="";continue;}
  if(typeof r[k]!=="string")return null;
  fields[k]=(r[k] as string).trim();
  if(fields[k].length>limits[k]||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(fields[k]))return null;
 }
 if(typeof r.transport!=="boolean"||typeof r.operator!=="boolean"||!listingUuid.test(fields.listingId)||
  !["bg","en","el","sr"].includes(fields.locale)||!validDay(fields.start)||!validDay(fields.end)||fields.end<fields.start||
  !fields.name||!fields.city||(!fields.phone&&!fields.email)||(r.transport&&!fields.address)||
  (fields.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))||
  (fields.phone&&(!/^[+\d\s().-]+$/.test(fields.phone)||fields.phone.replace(/\D/g,"").length<6)))return null;
 return {...fields,transport:r.transport,operator:r.operator};
}
export const rentalReference=(n:number|string)=>"RRQ-"+String(n).padStart(6,"0");
