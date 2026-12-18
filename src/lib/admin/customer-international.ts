import {referenceCountryFor} from "./customer-reference.ts";
import { CUSTOMER_PATH, CUSTOMER_UUID, customerFromForm, customerQuery, normalizeCustomer, type CustomerInput, type CustomerRow, type CustomerSummary } from "./customer-model.ts";

export const CUSTOMER_COUNTRIES = [
  {code:"BG",label:"България",language:"bg",phone:"+359",cities:["Благоевград","Бургас","Варна","Велико Търново","Видин","Враца","Габрово","Добрич","Казанлък","Кърджали","Кюстендил","Ловеч","Монтана","Пазарджик","Перник","Плевен","Пловдив","Разград","Русе","Силистра","Сливен","Смолян","София","Стара Загора","Търговище","Хасково","Шумен","Ямбол"]},
  {code:"GR",label:"Гърция",language:"el",phone:"+30",cities:["Александруполис","Атина","Волос","Драма","Игуменица","Йоанина","Кавала","Каламата","Катерини","Комотини","Ксанти","Ламия","Лариса","Патра","Серес","Солун","Трикала","Халкида","Ханя","Ираклион"]},
  {code:"RS",label:"Сърбия",language:"sr",phone:"+381",cities:["Белград","Бор","Валево","Враня","Заечар","Зренянин","Кикинда","Крагуевац","Кралево","Крушевац","Лесковац","Ниш","Нови Пазар","Нови Сад","Панчево","Пирот","Пожаревац","Смедерево","Сомбор","Сремска Митровица","Суботица","Ужице","Чачак","Шабац"]},
] as const;
export type KnownCountry = typeof CUSTOMER_COUNTRIES[number]["code"];
export type CountryChoice = KnownCountry | "other";
export const CUSTOMER_LANGUAGES = [{value:"",label:"Не е посочен"},{value:"bg",label:"Български"},{value:"el",label:"Гръцки"},{value:"sr",label:"Сръбски"},{value:"en",label:"Английски"}] as const;
export const CUSTOMER_CURRENCIES = [{value:"",label:"Не е посочена"},{value:"EUR",label:"EUR — евро"},{value:"RSD",label:"RSD — сръбски динар"},{value:"USD",label:"USD — щатски долар"},{value:"GBP",label:"GBP — британска лира"},{value:"CHF",label:"CHF — швейцарски франк"},{value:"BGN",label:"BGN — лев (исторически записи)"}] as const;
export const CUSTOMER_RELATIONSHIPS = [{value:"",label:"Не е посочен"},{value:"prospect",label:"Потенциален клиент"},{value:"customer",label:"Настоящ клиент"},{value:"partner",label:"Партньор"}] as const;
export const CUSTOMER_CHANNELS = [{value:"",label:"Без предпочитание"},{value:"phone",label:"Телефон"},{value:"email",label:"Имейл"}] as const;
export const CUSTOMER_INTERESTS = [{value:"sales",label:"Продажби"},{value:"rentals",label:"Наеми"},{value:"transport",label:"Транспорт"},{value:"service",label:"Сервиз"}] as const;

type ValueOf<T extends readonly {value:string}[]> = T[number]["value"];
export type CustomerPreferences = {
  region:string;
  postal_code:string;
  preferred_language:ValueOf<typeof CUSTOMER_LANGUAGES>;
  preferred_currency:ValueOf<typeof CUSTOMER_CURRENCIES>;
  relationship:ValueOf<typeof CUSTOMER_RELATIONSHIPS>;
  contact_channel:ValueOf<typeof CUSTOMER_CHANNELS>;
  interests:ValueOf<typeof CUSTOMER_INTERESTS>[];
};
export type InternationalCustomer = CustomerInput & CustomerPreferences;
export type InternationalCustomerRow = CustomerRow & CustomerPreferences;
export type InternationalSummary = CustomerSummary & Pick<CustomerPreferences,"relationship"|"preferred_language">;
export type DuplicateCandidate = {id:string;number:string;name:string;archived:boolean};
export type InternationalSaveState = {message:string;duplicates?:DuplicateCandidate[];confirmation?:string};
export const EMPTY_CUSTOMER_PREFERENCES:CustomerPreferences={region:"",postal_code:"",preferred_language:"",preferred_currency:"",relationship:"",contact_channel:"",interests:[]};

export function countryChoice(country:string):CountryChoice {
  const lower=country.trim().toLocaleLowerCase("bg");
  if(["българия","bulgaria","bg"].includes(lower))return "BG";
  if(["гърция","greece","gr","el","ελλάδα","ελλάς","hellas"].includes(lower))return "GR";
  if(["сърбия","serbia","rs","србија","srbija"].includes(lower))return "RS";
  return "other";
}
export function canonicalCountry(country:string):string {
  const info=CUSTOMER_COUNTRIES.find(c=>c.code===countryChoice(country));
  return info?.label??country.trim();
}
export function countryInfo(country:string){
  return CUSTOMER_COUNTRIES.find(c=>c.code===countryChoice(country));
}
export function countryTaxLabels(country:string){
  const key=countryChoice(country);
  if(key==="BG")return {registration:"ЕИК / БУЛСТАТ",vat:"ДДС номер",registrationHint:"",taxHint:"BG…"};
  if(key==="GR")return {registration:"Регистрационен номер (Γ.Ε.ΜΗ.)",vat:"Данъчен номер (ΑΦΜ / EL)",registrationHint:"",taxHint:"EL + 9 цифри или 9 цифри"};
  if(key==="RS")return {registration:"Регистрационен номер (матични број)",vat:"Данъчен номер (ПИБ)",registrationHint:"",taxHint:"9 цифри"};
  return {registration:"Регистрационен номер",vat:"Данъчен / ДДС номер",registrationHint:"",taxHint:""};
}
// Format only, not a check of registration or tax status. Do not silently rewrite
// an old identifier that is not in the expected format; database permits it unchanged.
export function normalizedTaxNumber(country:string,value:string):string {
  const code=countryChoice(country);
  if(code==="GR"&&/^(?:EL)?[0-9]{9}$/.test(value))return "EL"+value.replace(/^EL/,"");
  if(code==="RS"&&/^(?:RS)?[0-9]{9}$/.test(value))return value.replace(/^RS/,"");
  return value;
}
const allowed=<T extends readonly {value:string}[]>(options:T,value:unknown):value is ValueOf<T>=>typeof value==="string"&&options.some(o=>o.value===value);
export function preferenceLabel(options:readonly {value:string;label:string}[],value:string):string{
  return options.find(o=>o.value===value)?.label??"Не е посочено";
}
export function parseCustomerPreferences(data:unknown):CustomerPreferences|null{
  if(!data||typeof data!=="object")return null;
  const v=data as Record<string,unknown>;
  if((v.region!==undefined&&(typeof v.region!=="string"||v.region.length>100||/[\u0000-\u001f\u007f]/.test(v.region)))||typeof v.postal_code!=="string"||v.postal_code.trim().length>20||/[\u0000-\u001f\u007f]/.test(v.postal_code)
    ||!allowed(CUSTOMER_LANGUAGES,v.preferred_language)||!allowed(CUSTOMER_CURRENCIES,v.preferred_currency)
    ||!allowed(CUSTOMER_RELATIONSHIPS,v.relationship)||!allowed(CUSTOMER_CHANNELS,v.contact_channel)
    ||!Array.isArray(v.interests)||v.interests.length>4
    ||v.interests.some(i=>!allowed(CUSTOMER_INTERESTS,i))||new Set(v.interests).size!==v.interests.length)return null;
  return {region:typeof v.region==="string"?v.region.trim():"",postal_code:v.postal_code.trim(),preferred_language:v.preferred_language,preferred_currency:v.preferred_currency,relationship:v.relationship,contact_channel:v.contact_channel,interests: v.interests as CustomerPreferences["interests"]};
}
export function internationalFromForm(form:FormData):{data:CustomerInput;preferences:CustomerPreferences}|null{
  // Use the same base validation for all customer fields and five contacts.
  const data=customerFromForm(form);
  if(!data)return null;
  data.country=canonicalCountry(data.country);
  data.vat=normalizedTaxNumber(data.country,data.vat);
  if(data.phone===referenceCountryFor(data.country)?.dial)data.phone="";
  const normalized=normalizeCustomer(data);
  const preferences=parseCustomerPreferences({
    region:form.get("region")??"",postal_code:form.get("postal_code"),preferred_language:form.get("preferred_language"),preferred_currency:form.get("preferred_currency"),
    relationship:form.get("relationship"),contact_channel:form.get("contact_channel"),interests:form.getAll("interests")
  });
  return normalized&&preferences?{data:normalized,preferences}:null;
}
export function internationalDetail(value:unknown):InternationalCustomerRow|null{
  const base=normalizeCustomer(value),preferences=parseCustomerPreferences(value);
  if(!base||!preferences)return null;
  const row=value as CustomerRow;
  if(!CUSTOMER_UUID.test(row.id)||typeof row.number!=="string"||!/^\d+$/.test(row.number)||!Number.isSafeInteger(row.version)||row.version<1||typeof row.archived!=="boolean")return null;
  return {...row,...base,...preferences};
}
export function internationalQuery(params:Record<string,unknown>,limit:number){
  const base=customerQuery(params,limit);
  const country=params.country==="BG"||params.country==="GR"||params.country==="RS"||params.country==="other"?params.country:"all";
  const assignee=params.assignee==="unassigned"||typeof params.assignee==="string"&&CUSTOMER_UUID.test(params.assignee)?params.assignee:"all";
  const relationship=typeof params.relationship==="string"&&params.relationship&&allowed(CUSTOMER_RELATIONSHIPS,params.relationship)?params.relationship:"all";
  return {...base,country,assignee,relationship};
}
export function internationalListHref(query:ReturnType<typeof internationalQuery>,page:number){
  return CUSTOMER_PATH+"?"+new URLSearchParams({q:query.q,kind:query.kind,status:query.status,country:query.country,assignee:query.assignee,relationship:query.relationship,page:String(page)}).toString();
}
export function parseDuplicates(value:unknown):DuplicateCandidate[]|null{
  if(!Array.isArray(value)||value.length>5)return null;
  const result:DuplicateCandidate[]=[];
  for(const item of value){
    if(!item||typeof item!=="object"||typeof item.id!=="string"||!CUSTOMER_UUID.test(item.id)||typeof item.number!=="string"||!/^\d+$/.test(item.number)||typeof item.name!=="string"||typeof item.archived!=="boolean")return null;
    result.push({id:item.id,number:item.number,name:item.name,archived:item.archived});
  }
  return result;
}
