import {locales,type Locale} from "@/config/locales";
export type HolidayConfig={enabled:boolean;snow:boolean;santa:boolean;fireworks:boolean;start:string;end:string;noEndDate?:boolean;greeting:Record<Locale,string>;message:Record<Locale,string>};
export const defaultHoliday:HolidayConfig={
 enabled:true,snow:true,santa:true,fireworks:true,noEndDate:false,start:"2026-12-24",end:"2027-01-10",
 greeting:{bg:"Весела Коледа и щастлива Нова 2027 година!",en:"Merry Christmas and a Happy New Year 2027!",el:"Καλά Χριστούγεννα και ευτυχισμένο το 2027!",sr:"Srećan Božić i Nova 2027. godina!"},
 message:{bg:"Екипът на STAIGER BG ви пожелава здраве и успешна нова година.",en:"The STAIGER BG team wishes you health and a successful new year.",el:"Η ομάδα της STAIGER BG σας εύχεται υγεία και μια επιτυχημένη νέα χρονιά.",sr:"Tim STAIGER BG želi vam zdravlje i uspešnu novu godinu."}
};
export function validHoliday(v:unknown):v is HolidayConfig{
 if(!v||typeof v!=="object")return false;
 const c=v as HolidayConfig;
 const day=(s:unknown)=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 return [c.enabled,c.snow,c.santa,c.fireworks].every(x=>typeof x==="boolean")&&
  (c.noEndDate===undefined||typeof c.noEndDate==="boolean")&&day(c.start)&&
  (c.noEndDate?(c.end===""||day(c.end)):day(c.end)&&c.start<=c.end)&&
  locales.every(l=>[c.greeting?.[l],c.message?.[l]].every(t=>typeof t==="string"&&t.trim().length>0&&t.length<=250));
}
export function holidayIsActive(config:HolidayConfig,day:string):boolean{
 return config.enabled&&day>=config.start&&(config.noEndDate===true||day<=config.end);
}
export function sofiaDay(now:Date){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Sofia",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const part=(type:string)=>parts.find(p=>p.type===type)?.value??"";
 return part("year")+"-"+part("month")+"-"+part("day");
}
