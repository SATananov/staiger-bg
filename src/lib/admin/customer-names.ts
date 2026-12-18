import type {Locale} from "../../config/locales.ts";
export const NAME_LOCALES=["bg","en","el","sr"] as const;
export type CustomerNames=Partial<Record<Locale,string>>;

export function parseCustomerNames(value:unknown):CustomerNames|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const input=value as Record<string,unknown>;
  if(Object.keys(input).some(key=>!NAME_LOCALES.some(locale=>locale===key)))return null;
  const names:CustomerNames={};
  for(const locale of NAME_LOCALES){
    if(!(locale in input))continue;
    const raw=input[locale];
    if(typeof raw!=="string"||raw.length>180||/[\u0000-\u001f\u007f]/.test(raw))return null;
    if(raw.trim())names[locale]=raw.trim();
  }
  return names;
}
export function readCustomerNames(row:unknown):CustomerNames {
  if(!row||typeof row!=="object"||!("localized_names" in row))return {};
  return parseCustomerNames(row.localized_names)??{};
}
export function customerDisplayName(original:string,names:CustomerNames,locale:Locale):string {
  return names[locale]||original;
}
export function customerNamesFromForm(form:FormData):CustomerNames|null {
  return parseCustomerNames(Object.fromEntries(NAME_LOCALES.map(locale=>[locale,form.get("localized_name_"+locale)??""])));
}
