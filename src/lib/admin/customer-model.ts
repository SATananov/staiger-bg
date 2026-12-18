export const CUSTOMER_PATH = "/admin/workspace/customers";
export const CUSTOMER_PERMISSION = "customers:manage" as const;
export const CUSTOMER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CONTACT_LIMIT = 5;
export type CustomerKind = "company" | "person";
export type CustomerContact = {name:string; position:string; email:string; phone:string};
export type CustomerInput = {
  kind:CustomerKind; name:string; country:string; registration:string; vat:string; representative:string;
  city:string; address:string; email:string; phone:string; notes:string; assignee:string|null; contacts:CustomerContact[];
};
export type CustomerRow = CustomerInput & {id:string; number:string; version:number; archived:boolean; created_at:string; updated_at:string; assignee_label:string|null};
export type CustomerAssignee = {user_id:string;label:string};
export type CustomerSummary = Pick<CustomerRow,"id"|"number"|"kind"|"name"|"country"|"registration"|"city"|"email"|"phone"|"archived"|"assignee_label">;
export type CustomerEvent = {event_id:string;occurred_at:string;actor_label:string;action_label:string};
export type CustomerSaveState = {message:string};
export const EMPTY_CONTACT:CustomerContact = {name:"",position:"",email:"",phone:""};
export const EMPTY_CUSTOMER:CustomerInput = {
  kind:"company",name:"",country:"България",registration:"",vat:"",representative:"",city:"",address:"",
  email:"",phone:"",notes:"",assignee:null,contacts:[]
};
export const CUSTOMER_LIMITS = {name:180,country:100,registration:40,vat:40,representative:160,city:100,address:300,email:254,phone:60,notes:3000} as const;
export function isCustomerEmail(value:string):boolean {
  return value==="" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
const cleanText = (value:unknown,max:number):string|null => {
  if(typeof value!=="string")return null;
  const text=value.trim();
  return text.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)?text:null;
};
const singleLine = (value:unknown,max:number):string|null => {
  const text=cleanText(value,max);
  return text!==null&&!/[\r\n\t]/.test(text)?text:null;
};
export function normalizeCustomer(value:unknown):CustomerInput|null {
  if(!value||typeof value!=="object")return null;
  const v=value as Record<string,unknown>;
  if(v.kind!=="company"&&v.kind!=="person")return null;
  const fields={} as Record<keyof typeof CUSTOMER_LIMITS,string>;
  for(const key of Object.keys(CUSTOMER_LIMITS) as (keyof typeof CUSTOMER_LIMITS)[]){
    const val=(key==="notes"?cleanText:singleLine)(v[key],CUSTOMER_LIMITS[key]);
    if(val===null)return null;
    fields[key]=val;
  }
  if(!fields.name||!fields.country||!isCustomerEmail(fields.email))return null;
  if(v.kind==="person"&&(fields.registration||fields.vat||fields.representative))return null;
  fields.registration=fields.registration.toUpperCase();
  fields.vat=fields.vat.toUpperCase();
  if(fields.registration&&!/^[A-Z0-9][A-Z0-9 .\/-]*$/.test(fields.registration))return null;
  if(fields.vat&&!/^[A-Z0-9][A-Z0-9 .\/-]*$/.test(fields.vat))return null;
  if(fields.country.toLocaleLowerCase("bg")==="българия"){
    if(fields.registration&&!/^(?:[0-9]{9}|[0-9]{13})$/.test(fields.registration))return null;
    if(fields.vat&&!/^BG[0-9]{9,10}$/.test(fields.vat))return null;
  }
  if(v.assignee!==null&&(typeof v.assignee!=="string"||!CUSTOMER_UUID.test(v.assignee)))return null;
  if(!Array.isArray(v.contacts)||v.contacts.length>CONTACT_LIMIT)return null;
  const contacts:CustomerContact[]=[];
  for(const contact of v.contacts){
    if(!contact||typeof contact!=="object")return null;
    const c=contact as Record<string,unknown>;
    const name=singleLine(c.name,160),position=singleLine(c.position,100),email=singleLine(c.email,254),phone=singleLine(c.phone,60);
    if(name===null||position===null||email===null||phone===null||!isCustomerEmail(email))return null;
    if(!name&&!position&&!email&&!phone)continue;
    if(!name)return null;
    contacts.push({name,position,email,phone});
  }
  return {...fields,kind:v.kind,assignee:v.assignee as string|null,contacts};
}
export function customerFromForm(form:FormData):CustomerInput|null {
  const data:Record<string,unknown>={kind:form.get("kind"),assignee:form.get("assignee")===""?null:form.get("assignee")};
  for(const key of Object.keys(CUSTOMER_LIMITS))data[key]=form.get(key);
  data.contacts=Array.from({length:CONTACT_LIMIT},(_,i)=>({
    name:form.get("contactName"+i)??"",position:form.get("contactPosition"+i)??"",email:form.get("contactEmail"+i)??"",phone:form.get("contactPhone"+i)??""
  }));
  return normalizeCustomer(data);
}
export function customerVersion(value:unknown):number|null {
  if(typeof value!=="string"||!/^\d+$/.test(value))return null;
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>=1&&n<2147483647?n:null;
}
export function customerQuery(params:Record<string,unknown>,limit:number) {
  const q=typeof params.q==="string"?params.q.trim().slice(0,100):"";
  const kind=params.kind==="company"||params.kind==="person"?params.kind:"all";
  const status=params.status==="archived"||params.status==="all"?params.status:"active";
  const requested=typeof params.page==="string"&&/^\d+$/.test(params.page)?Number(params.page):1;
  const maxPage=Math.floor(100000/limit)+1;
  const page=Number.isSafeInteger(requested)&&requested>0?Math.min(requested,maxPage):1;
  return {q,kind,status,page,maxPage,offset:(page-1)*limit};
}
export function customerListHref(query:ReturnType<typeof customerQuery>,page:number) {
  const params=new URLSearchParams({q:query.q,kind:query.kind,status:query.status,page:String(page)});
  return CUSTOMER_PATH+"?"+params.toString();
}
export function customerError(code:string|undefined):string {
  if(code==="23505")return "Вече има клиент с този регистрационен номер. Потърсете го, включително в архива.";
  if(code==="40001")return "Записът е променен от друг служител. Отворете актуалното досие, преди да запазите отново.";
  if(code==="42501")return "Нямате право да извършите това действие.";
  if(code==="22023"||code==="23514")return "Проверете въведените данни и отговорния служител.";
  return "Записът не беше запазен. Опитайте отново.";
}
