import specUi from "./specification-ui.module.css";
import {savePublishedSpecRevision} from "./spec-revision-actions";
import { ConfirmSubmit } from "@/app/admin/ui/confirm-submit";
import { removeMachineSpecifications } from "./actions";
import {AdminOption} from "@/lib/admin/admin-option";
import {AdminText} from "@/lib/admin/admin-locale-context";
import { saveMachineSpecifications } from "./actions";
import { adminStyles as styles } from "@/app/admin/admin-ui";

type Definition = { id: string; stable_key: string; value_kind: string; unit_code: string | null; is_required: boolean; is_active: boolean; sort_order: number; allowed_values: string[]; allowed_units: string[]; minimum_value: number | null; maximum_value: number | null; label: string };
type Value = { definition_id: string; text_value: string | null; integer_value: number | null; decimal_value: number | null; boolean_value: boolean | null; enum_value: string | null; dimensions_value: Record<string, { value: string | number; unit: string }> | null; value_unit: string | null; raw_value: string | null; review_status: string };
const dimensions = ["length", "width", "height", "depth"] as const;
const dimensionLabels: Record<(typeof dimensions)[number], string> = { length: "Дължина", width: "Ширина", height: "Височина", depth: "Дълбочина" };
function shown(value: Value) { if (value.dimensions_value) return Object.entries(value.dimensions_value).map(([key, part]) => `${dimensionLabels[key as keyof typeof dimensionLabels] ?? key}: ${part.value} ${part.unit}`).join(" · "); return value.text_value ?? value.integer_value ?? value.decimal_value ?? (value.boolean_value == null ? null : value.boolean_value ? "Да" : "Не") ?? value.enum_value ?? null; }
export function MachineSpecificationsForm({ machineId, rowVersion, definitions, values, editable, completeness, completenessAvailable, revision }: { machineId: string; rowVersion: number; definitions: Definition[]; values: Value[]; editable: boolean; completeness: { required_count: number; completed_required_count: number; missing_required: { stable_key: string }[] } | null; completenessAvailable: boolean; revision?: {draftVersion:number} }) {
  const byId = new Map(values.map((value) => [value.definition_id, value]));
  const active = definitions.filter((definition) => definition.is_active);
  const grouped = new Map<string, Definition[]>();
  for (const definition of active) {
    const key = definition.stable_key.toLowerCase();
    const group = /dimension|length|width|height|depth|weight|mass|size/.test(key) ? "Размери и маса" : /reach|lift|load|capacity|height|speed|working/.test(key) ? "Работни параметри" : /engine|drive|power|fuel|wheel|transmission|configuration|stabilizer/.test(key) ? "Задвижване и конфигурация" : "Допълнителни характеристики";
    grouped.set(group, [...(grouped.get(group) ?? []), definition]);
  }
  return <section className={styles.section}><h2><AdminText text="Технически спецификации"/></h2>
    {!revision && (!completenessAvailable ? <p className={styles.muted}><AdminText text="Пълнотата на задължителните спецификации временно не е достъпна."/></p> : completeness ? (
      completeness.required_count === 0
        ? <p className={specUi.note}><AdminText text="Няма зададени задължителни характеристики."/></p>
        : <div className={styles.specCompleteness}><strong><AdminText text="Попълнени задължителни характеристики"/> · {completeness.completed_required_count} / {completeness.required_count}</strong><p><AdminText text="Липсващи"/>: {completeness.missing_required.length}</p></div>
    ) : null)}
    {definitions.length === 0 ? <p className={styles.muted}><AdminText text="За тази категория още няма дефинирани спецификации."/></p> : <>
      {editable && active.length > 0 && <form action={revision?savePublishedSpecRevision:saveMachineSpecifications} className={styles.form}>
        {revision&&<input type="hidden" name="draftVersion" value={revision.draftVersion}/> }
        <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/>
        <p className={specUi.note}><AdminText text={revision?"Промените се записват в чернова. Празните полета запазват текущите стойности.":"Празните полета запазват текущите стойности. Неизвестните стойности остават празни."}/></p>
        {[...grouped].map(([groupName, groupDefinitions]) => <details className={styles.specGroup} key={groupName} open><summary><AdminText text={groupName}/><small>{groupDefinitions.length} характеристики</small></summary><div className={styles.specGroupBody}><div className={styles.specFieldsGrid}>{groupDefinitions.map((definition) => {
          const existing = byId.get(definition.id); const field = `spec_${definition.id}`;
          const units = definition.allowed_units.length ? definition.allowed_units : definition.unit_code ? [definition.unit_code] : [];
          const unit = existing?.value_unit ?? definition.unit_code ?? "";
          const rangeHint = definition.minimum_value !== null || definition.maximum_value !== null ? `Допустим диапазон в основна единица ${definition.unit_code ?? "не е зададена"}: ${definition.minimum_value ?? "без минимум"} – ${definition.maximum_value ?? "без максимум"}.` : null;
          return <fieldset className={`${styles.section} ${styles.specFieldset}`} key={definition.id}><legend>{definition.label || definition.stable_key} {definition.is_required && <span className={styles.specRequired}><AdminText text="ЗАДЪЛЖИТЕЛНА"/></span>}</legend>
            <input type="hidden" name="definitionId" value={definition.id}/>
            {definition.value_kind === "text" && <label className={styles.field}><AdminText text="Стойност"/><input aria-label={`${definition.label} · стойност`} className={styles.control} name={`${field}_text`} defaultValue={existing?.text_value ?? ""} maxLength={4000}/></label>}
            {definition.value_kind === "integer" && <><div className={styles.specValueRow}><label className={styles.field}><AdminText text="Стойност"/><input aria-label={`${definition.label} · стойност`} className={styles.control} name={`${field}_integer`} type="number" step="1" defaultValue={existing?.integer_value ?? ""}/></label>{units.length > 0 && <label className={styles.field}><AdminText text="Единица"/><select aria-label={`${definition.label} · единица`} className={styles.control} name={`${field}_unit`} defaultValue={unit}>{units.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>}</div>{rangeHint && <p className={styles.muted}>{rangeHint}</p>}</>}
            {definition.value_kind === "decimal" && <><div className={styles.specValueRow}><label className={styles.field}><AdminText text="Стойност"/><input aria-label={`${definition.label} · стойност`} className={styles.control} name={`${field}_decimal`} type="number" step="any" defaultValue={existing?.decimal_value ?? ""}/></label>{units.length > 0 && <label className={styles.field}><AdminText text="Единица"/><select aria-label={`${definition.label} · единица`} className={styles.control} name={`${field}_unit`} defaultValue={unit}>{units.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>}</div>{rangeHint && <p className={styles.muted}>{rangeHint}</p>}</>}
            {definition.value_kind === "boolean" && <label className={styles.field}><AdminText text="Стойност"/><select aria-label={definition.label} className={styles.control} name={`${field}_boolean`} defaultValue={existing?.boolean_value == null ? "" : String(existing.boolean_value)}><AdminOption value="" text="Няма въведена стойност"/><AdminOption value="true" text="Да"/><AdminOption value="false" text="Не"/></select></label>}
            {definition.value_kind === "enum" && <label className={styles.field}><AdminText text="Стойност"/><select aria-label={definition.label} className={styles.control} name={`${field}_enum`} defaultValue={existing?.enum_value ?? ""}><AdminOption value="" text="Няма въведена стойност"/>{definition.allowed_values.map((item) => <option value={item} key={item}>{item}</option>)}</select></label>}
            {definition.value_kind === "dimensions" && <><p className={styles.muted}><AdminText text="За всяка размерност въведете стойност и мерна единица. Оставете двете празни, за да запазите записаните данни."/></p><div className={styles.specFieldsGrid}>{dimensions.map((dimension) => { const part = existing?.dimensions_value?.[dimension]; return <label className={styles.field} key={dimension}><AdminText text={dimensionLabels[dimension]}/><div className={styles.specValueRow}><input aria-label={`${definition.label} · ${dimensionLabels[dimension]}`} className={styles.control} name={`${field}_${dimension}`} type="number" step="any" defaultValue={part?.value ?? ""}/><select aria-label={`${definition.label} · ${dimensionLabels[dimension]} · единица`} className={styles.control} name={`${field}_${dimension}_unit`} defaultValue={part?.unit ?? ""}><AdminOption value="" text="Единица"/>{units.map((item) => <option key={item} value={item}>{item}</option>)}</select></div></label>; })}</div>{rangeHint && <p className={styles.muted}>{rangeHint}</p>}</>}
            {existing?.raw_value != null && <details className={styles.sourceValueDetails}><summary><AdminText text="Оригинална стойност от източника"/></summary><p>{existing.raw_value}</p></details>}
          </fieldset>;
        })}</div></div></details>)}
        <div className={`${styles.formActionBar} ${revision?specUi.stickyActions:""}`}><span className={styles.statusText}><AdminText text="Промените се записват като чернова."/></span><button className={styles.button}><AdminText text={revision?"Запази черновата":"Запази спецификациите"}/></button></div>
      </form>}
      {editable && !revision && values.length > 0 && <form action={removeMachineSpecifications}>
  <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="scope" value="all"/>
  <ConfirmSubmit className={styles.secondary} message="Да се изчистят ли всички записани характеристики на тази чернова?">Изчисти всички характеристики</ConfirmSubmit>
</form>}
      {!revision && values.length > 0 && <div>
        <h3><AdminText text="Записани стойности"/></h3>
        <div className={specUi.tableWrap}><table className={specUi.table}>
          <thead><tr><th scope="col"><AdminText text="Характеристика"/></th><th scope="col"><AdminText text="Стойност"/></th><th scope="col"><AdminText text="Единица"/></th>{editable && <th scope="col"><AdminText text="Действие"/></th>}</tr></thead>
          <tbody>{values.map(value=>{
            const definition=definitions.find(item=>item.id===value.definition_id);
            const label=(definition?.label||definition?.stable_key||"Характеристика").replace(/[:：]\s*$/, "");
            return <tr key={value.definition_id}>
              <td>{label}{value.raw_value!=null && <details className={specUi.source}><summary><AdminText text="Оригинална стойност от източника"/></summary><p>{value.raw_value}</p></details>}</td>
              <td>{String(shown(value)??"—")}</td><td>{value.value_unit??"—"}</td>
              {editable && <td><form action={removeMachineSpecifications}>
                <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="definitionId" value={value.definition_id}/>
                <ConfirmSubmit className={styles.secondary} message="Да се изтрие ли тази характеристика?"><AdminText text="Изтрий"/></ConfirmSubmit>
              </form></td>}
            </tr>;
          })}</tbody>
        </table></div>
      </div>}
      {definitions.some((definition) => !definition.is_active && byId.has(definition.id)) && <p className={styles.muted}><AdminText text="Неактивните дефиниции се пазят заедно със стойностите и не могат да се редактират."/></p>}
      {!editable && <p className={styles.muted}><AdminText text="Спецификациите са само за преглед. Публикуваното съдържание се редактира чрез одобрена редакция."/></p>}
      {editable && active.length === 0 && <p className={styles.muted}><AdminText text="Няма активни дефиниции за въвеждане."/></p>}
    </>}
  </section>;
}
