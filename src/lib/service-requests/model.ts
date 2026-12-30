export const requestKinds=["maintenance","repair","diagnostics","inspection","other"] as const;
export const ownerships=["sold","rented","personal"] as const;
export const serviceModes=["workshop","mobile"] as const;
export type RequestKind=typeof requestKinds[number];
export type RequestPayload={
 kind:RequestKind;ownership:typeof ownerships[number];mode:typeof serviceModes[number];
 model:string;code:string;description:string;name:string;phone:string;email:string;
 city:string;address:string;date:string;replyLanguage:"bg"|"en"|"el"|"sr";
};
export function parseServiceRequest(value:unknown):RequestPayload|null {
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const input=value as Record<string,unknown>;
 if(!requestKinds.includes(input.kind as RequestKind)||
  !ownerships.includes(input.ownership as RequestPayload["ownership"])||
  !serviceModes.includes(input.mode as RequestPayload["mode"]))return null;
 const limits={model:160,code:100,description:4000,name:160,phone:40,email:254,city:100,address:300,date:10,replyLanguage:2} as const;
 const fields={} as Record<keyof typeof limits,string>;
 for(const key of Object.keys(limits) as (keyof typeof limits)[]){
  if(typeof input[key]!=="string")return null;
  fields[key]=(input[key] as string).trim();
  if(fields[key].length>limits[key]||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(fields[key]))return null;
 }
 if(!fields.model||!fields.description||!fields.name||(!fields.phone&&!fields.email)||!(["bg","en","el","sr"] as const).includes(fields.replyLanguage as "bg"|"en"|"el"|"sr"))return null;
 if(fields.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))return null;
 if(fields.phone&&(!/^[+\d\s().-]+$/.test(fields.phone)||fields.phone.replace(/\D/g,"").length<6))return null;
 if(input.mode==="mobile"&&!fields.city)return null;
 if(fields.date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fields.date))return null;
  const day=new Date(fields.date+"T12:00:00Z");
  if(Number.isNaN(day.getTime())||day.toISOString().slice(0,10)!==fields.date)return null;
 }
 return {...fields,kind:input.kind as RequestKind,ownership:input.ownership as RequestPayload["ownership"],mode:input.mode as RequestPayload["mode"],replyLanguage:fields.replyLanguage as RequestPayload["replyLanguage"]};
}
export const requestNumber=(n:number|string)=>"SRQ-"+String(n).padStart(6,"0");
export const requestKindLabels:Record<RequestKind,string>={maintenance:"Профилактика",repair:"Ремонт",diagnostics:"Диагностика",inspection:"Преглед",other:"Друго"};
