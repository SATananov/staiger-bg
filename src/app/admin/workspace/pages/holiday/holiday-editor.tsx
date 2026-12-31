import {locales,localeNames} from "@/config/locales";
import type {HolidayConfig} from "@/lib/holiday/model";
import {WinterArt} from "@/components/holiday/holiday-visual";
import {HolidayPeriodFields} from "./period-fields";
import styles from "./editor.module.css";
export function HolidayEditor({config,version,action,preview=false}:{config:HolidayConfig;version:number;action?:(form:FormData)=>Promise<void>;preview?:boolean}){
 const fields=<>
 <input type="hidden" name="version" value={version}/>
 <div className={styles.preview}><div><small>ПРЕГЛЕД · BG</small><h2>{config.greeting.bg}</h2><p>{config.message.bg}</p></div><div><WinterArt santa={config.santa}/></div></div>
 <fieldset><legend>Период и ефекти</legend>
 <HolidayPeriodFields start={config.start} end={config.end} noEndDate={config.noEndDate===true}/>
 {([["enabled","Включи празничната визия"],["snow","Сняг във всички секции"],["santa","Дядо Коледа на началната страница"],["fireworks","Фойерверки от 31 декември до 2 януари"]] as const).map(([k,label])=><label className={styles.check} key={k}><input type="checkbox" name={k} defaultChecked={config[k]}/>{label}</label>)}
 </fieldset>
 <h2>Поздрави</h2>
 {locales.map(l=><details key={l} open={l==="bg"}><summary>{localeNames[l]}</summary>
 <label>Поздрав<input name={"greeting."+l} defaultValue={config.greeting[l]} maxLength={250} required/></label>
 <label>Съобщение<textarea name={"message."+l} defaultValue={config.message[l]} maxLength={250} rows={2} required/></label>
 </details>)}
 <p>Промените се публикуват веднага след запис. Датите са по часовата зона на София. При „Без крайна дата“ поздравът остава активен до ръчно изключване.</p>
 {preview?<button type="button" className={styles.primary} disabled>Публикуването е изключено в прегледа</button>:<button className={styles.primary}>Публикувай настройките</button>}
 </>;
 return preview?<div className={styles.form}>{fields}</div>:<form action={action} className={styles.form}>{fields}</form>;
}
