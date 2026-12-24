export type BusinessKind="sales"|"transport";
export type BusinessPayload={
 name:string;email:string;phone:string;locale:"bg"|"en"|"el"|"sr";
 pickup:string;delivery:string;load:string;weight:string;dimensions:string;date:string;notes:string;
};
const limits={name:160,email:254,phone:40,locale:2,pickup:300,delivery:300,load:160,weight:100,dimensions:160,date:10,notes:4000} as const;
export function parseBusinessPayload(value:unknown,kind:BusinessKind):BusinessPayload|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const input=value as Record<string,unknown>,out={} as Record<keyof typeof limits,string>;
 for(const key of Object.keys(limits) as (keyof typeof limits)[]){
  const v=input[key]??"";
  if(typeof v!=="string")return null;
  out[key]=v.trim();
  if(out[key].length>limits[key]||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(out[key]))return null;
 }
 if(!out.name||(!out.email&&!out.phone)||!["bg","en","el","sr"].includes(out.locale)||
  (out.email&&!/^[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[^\s@<>(),;:]+$/.test(out.email))||
  (out.phone&&(!/^[+\d\s().-]+$/.test(out.phone)||out.phone.replace(/\D/g,"").length<6))||
  (out.date&&!/^\d{4}-\d{2}-\d{2}$/.test(out.date))||
  (kind==="transport"&&(!out.pickup||!out.delivery||!out.load)))return null;
 return out as BusinessPayload;
}
