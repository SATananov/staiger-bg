import Link from "next/link";
import {readOfferPreviews} from "../machines/offer-visual";
import {type MachinePreview} from "../machines/machine-thumbnail";
import {CategoryThumbnail} from "../machines/category-thumbnail";
import visualStyles from "../machines/machine-thumbnail.module.css";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { StatePanel } from "@/app/admin/ui/components";
import { saveCategory, saveSpecificationDefinition } from "./actions";

type LocaleRow={locale:string;name?:string;label?:string;description?:string|null};
type Category={id:string;slug:string;sort_order:number;is_active:boolean;publication_status:string;category_translations:LocaleRow[]};
type Definition={id:string;category_id:string;stable_key:string;value_kind:string;unit_code:string|null;is_required:boolean;is_active:boolean;sort_order:number;allowed_values:string[];allowed_units:string[];minimum_value:number|null;maximum_value:number|null;specification_definition_translations:LocaleRow[]};
const locales = [["bg-BG", "Български"], ["en-GB", "English"], ["el-GR", "Ελληνικά"], ["sr-Latn-RS", "Srpski"]] as const;
function LanguageFields({rows,category=false}:{rows:LocaleRow[];category?:boolean}){const prefix=category?"category":"definition";return <><div className={styles.languagePanels}>{locales.map(([locale,label])=>{const row=rows.find(r=>r.locale===locale);return <details key={locale} open={locale==="bg-BG"}><summary>{label}{locale==="bg-BG"?" · източник":""}</summary><div className={styles.grid}><label className={styles.field}>{category?"Наименование":"Етикет"}<input className={styles.control} name={`${prefix}_${locale}`} defaultValue={row?.name??row?.label??""} maxLength={160} required={locale==="bg-BG"}/></label>{category&&<label className={styles.field}>Описание<textarea className={styles.control} name={`description_${locale}`} defaultValue={row?.description??""} maxLength={2000} rows={2}/></label>}</div></details>})}</div></>}
function CategoryFields({category}:{category?:Category}){return <><input type="hidden" name="categoryId" value={category?.id??""}/><div className={styles.grid}><label className={styles.field}>Системен ключ<input className={styles.control} name="slug" defaultValue={category?.slug??""} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={100}/></label><label className={styles.field}>Ред<input className={styles.control} name="sortOrder" type="number" step="1" defaultValue={category?.sort_order??0}/></label><label className={styles.checkField}><input type="checkbox" name="isActive" defaultChecked={category?.is_active??true}/> Активна</label></div><LanguageFields rows={category?.category_translations??[]} category/></>}
function DefinitionFields({categoryId,definition}:{categoryId:string;definition?:Definition}){return <><input type="hidden" name="definitionId" value={definition?.id??""}/><input type="hidden" name="categoryId" value={categoryId}/><div className={styles.grid}><label className={styles.field}>Стабилен ключ<input className={styles.control} name="stableKey" required pattern="[a-z][a-z0-9_]{0,80}" defaultValue={definition?.stable_key??""}/></label><label className={styles.field}>Тип<select className={styles.control} name="valueKind" defaultValue={definition?.value_kind??"text"}>{["text","integer","decimal","boolean","enum","dimensions"].map(v=><option key={v}>{v}</option>)}</select></label><label className={styles.field}>Основна единица<input className={styles.control} name="unitCode" defaultValue={definition?.unit_code??""}/></label><label className={styles.field}>Разрешени единици<input className={styles.control} name="allowedUnits" defaultValue={definition?.allowed_units.join(", ")??""}/></label><label className={styles.field}>Разрешени стойности<input className={styles.control} name="allowedValues" defaultValue={definition?.allowed_values.join(", ")??""}/></label><label className={styles.field}>Минимум<input className={styles.control} name="minimumValue" type="number" step="any" defaultValue={definition?.minimum_value??""}/></label><label className={styles.field}>Максимум<input className={styles.control} name="maximumValue" type="number" step="any" defaultValue={definition?.maximum_value??""}/></label><label className={styles.field}>Ред<input className={styles.control} name="sortOrder" type="number" step="1" defaultValue={definition?.sort_order??0}/></label><label className={styles.checkField}><input type="checkbox" name="isRequired" defaultChecked={definition?.is_required??false}/> Задължителна</label><label className={styles.checkField}><input type="checkbox" name="isDefinitionActive" defaultChecked={definition?.is_active??true}/> Активна</label></div><LanguageFields rows={definition?.specification_definition_translations??[]}/></>}

export default async function CategoriesPage({searchParams}:{searchParams:Promise<{saved?:string;error?:string}>}){
 const staff=await requireStaffPage("admin:read");const {saved,error}=await searchParams;const canManage=staff.roles.some(r=>r==="owner"||r==="admin");
 const [{data:categories,error:categoryError},{data:definitions,error:definitionError},{data:machines}]=await Promise.all([staff.client.from("categories").select("id,slug,sort_order,is_active,publication_status,category_translations(locale,name,description)").order("sort_order").limit(500),staff.client.from("specification_definitions").select("id,category_id,stable_key,value_kind,unit_code,is_required,is_active,sort_order,allowed_values,allowed_units,minimum_value,maximum_value,specification_definition_translations(locale,label)").order("sort_order").limit(2000),staff.client.from("machines").select("id,category_id").is("deleted_at",null).limit(5000)]);
 const cats=(categories??[]) as unknown as Category[],defs=(definitions??[]) as unknown as Definition[];const countByCategory=new Map<string,number>();for(const m of machines??[])countByCategory.set(m.category_id,(countByCategory.get(m.category_id)??0)+1);
 const candidates=new Map<string,string[]>();
 for(const m of machines??[]){
  const group=candidates.get(m.category_id)??[];
  group.push(m.id);
  candidates.set(m.category_id,group);
 }
 const previews=await readOfferPreviews(staff.client,[...candidates.values()].flat());
 const categoryPreviews=new Map<string,MachinePreview>();
 for(const [categoryId,ids] of candidates){
  const id=ids.find(id=>{const p=previews.get(id);return p&&!p.provisional;})
   ??ids.find(id=>previews.has(id));
  const p=id?previews.get(id):undefined;
  if(id&&p)categoryPreviews.set(categoryId,{...p,machineId:id});
 }

 return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}><div className={styles.pageHeading}><div><h1>Категории и характеристики</h1><p className={styles.muted}>Стабилните системни ключове и съществуващите връзки се запазват.</p></div><span className={styles.status}>{cats.length} категории · {defs.length} характеристики</span></div>
 {saved&&<StatePanel state="ready">Промяната е записана.</StatePanel>}{error&&<StatePanel state="error">{error==="review_required"?"Промяната на превод или описание за публикувана категория не беше приложена. Необходима е одобрена редакция.":"Промяната не беше записана. Проверете правата и системните ключове."}</StatePanel>}
 {categoryError||definitionError?<StatePanel state="unavailable">Категориите или характеристиките не са достъпни.</StatePanel>:<>
 {canManage&&<details className={styles.categoryAccordion}><summary>Нова категория</summary><section className={styles.section}><form action={saveCategory} className={styles.form}><CategoryFields/><button className={styles.button}>Създай категория</button></form></section></details>}
 {cats.map(c=>{const name=c.category_translations.find(t=>t.locale==="bg-BG")?.name??c.slug;const categoryDefs=defs.filter(d=>d.category_id===c.id);return <details className={styles.categoryAccordion} key={c.id}><summary className={visualStyles.category}><CategoryThumbnail slug={c.slug} preview={categoryPreviews.get(c.id)} label={name}/><strong>{name}</strong><small>{categoryDefs.length} характеристики · {countByCategory.get(c.id)??0} машини</small></summary><section className={styles.section}><p>Системен ключ · {c.slug}</p><div className={styles.actions}><strong>{c.is_active?"Активна":"Неактивна"}</strong><span>·</span><span>{c.publication_status==="published"?"Публикувана":"Чернова"}</span><Link href={`/admin/workspace/machines?category=${c.id}`}>Прегледай машините</Link></div>
 {canManage&&<details className={styles.definitionAccordion}><summary>Основни данни и преводи</summary><form action={saveCategory} className={styles.form}><CategoryFields category={c}/><button className={styles.secondary}>Запази категорията</button></form></details>}
 <h2>Характеристики</h2>{categoryDefs.map(d=><details className={styles.definitionAccordion} key={d.id}><summary><strong>{d.specification_definition_translations.find(t=>t.locale==="bg-BG")?.label??d.stable_key}</strong><small>{d.stable_key} · {d.value_kind}{d.unit_code?` · ${d.unit_code}`:""}</small></summary>{canManage?<form action={saveSpecificationDefinition} className={styles.form}><DefinitionFields categoryId={c.id} definition={d}/><button className={styles.secondary}>Запази характеристиката</button></form>:<p>{d.is_active?"Активна":"Неактивна"} · {d.is_required?"Задължителна":"Незадължителна"}</p>}</details>)}
 {canManage&&<details className={styles.definitionAccordion}><summary>Добави характеристика</summary><form action={saveSpecificationDefinition} className={styles.form}><DefinitionFields categoryId={c.id}/><button className={styles.secondary}>Създай характеристика</button></form></details>}
 </section></details>})}
 </>}</AdminFrame>
}

/* STAIGER_MACHINE_UNIFIED */
