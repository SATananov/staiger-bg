import "server-only";
import {getSiteOrigin} from "@/lib/supabase/config";
import {staigerLogoBase64} from "./logo";

export type EmailJob = {
 id:string; lease:string; kind:"rental"|"service"|"sales"|"transport";
 reference:string; audience:"team"|"customer"; payload:Record<string,unknown>; attempt:number;
};
const labels={
 bg:{rental:"Наем",service:"Сервиз",sales:"Продажба",transport:"Транспорт",thanks:"Благодарим за запитването",received:"Получихме запитването Ви. Нашият екип ще се свърже с Вас.",reference:"Номер",team:"Ново запитване",open:"Отвори администрацията"},
 en:{rental:"Rental",service:"Service",sales:"Sales",transport:"Transport",thanks:"Thank you for your enquiry",received:"We received your enquiry. Our team will contact you.",reference:"Reference",team:"New enquiry",open:"Open administration"},
 el:{rental:"Ενοικίαση",service:"Σέρβις",sales:"Πώληση",transport:"Μεταφορά",thanks:"Ευχαριστούμε για το αίτημά σας",received:"Λάβαμε το αίτημά σας. Η ομάδα μας θα επικοινωνήσει μαζί σας.",reference:"Αριθμός",team:"Νέο αίτημα",open:"Άνοιγμα διαχείρισης"},
 sr:{rental:"Najam",service:"Servis",sales:"Prodaja",transport:"Prevoz",thanks:"Hvala na upitu",received:"Primili smo vaš upit. Naš tim će vas kontaktirati.",reference:"Broj",team:"Novi upit",open:"Otvori administraciju"}
};
const fieldNames:Record<string,string>={name:"Клиент",email:"Имейл",phone:"Телефон",model:"Машина",listingCode:"Код на обявата",code:"Код",start:"Начало",end:"Край",country:"Държава",city:"Град",address:"Адрес",notes:"Бележки",transport:"Транспорт",operator:"Оператор",kind:"Вид",mode:"Режим",ownership:"Собственост",description:"Описание",date:"Дата",pickup:"Товарене",delivery:"Разтоварване",load:"Товар",weight:"Тегло",dimensions:"Размери"};
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"} as Record<string,string>)[c]??c);
const validEmail=(s:string)=>s.length<=254&&/^[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[^\s@<>(),;:]+$/.test(s);
export function renderEmail(job:EmailJob,from:string) {
 const p=job.payload??{}, mail=typeof p.email==="string"?p.email.trim():"";
 const team=job.audience==="team";
 const language=typeof p.replyLanguage==="string"?p.replyLanguage:typeof p.locale==="string"?p.locale:"bg";
 const lang=!team&&language&&language in labels?language as keyof typeof labels:"bg";
 const l=labels[lang], service=job.kind==="service";
 const recipient=team?(service?"service@steiger-bg.com":"office@steiger-bg.com"):mail;
 if(!validEmail(from)||!validEmail(recipient))throw new Error("invalid_address");
 const subject=team?l.team+" · "+l[job.kind]+" · "+job.reference:l.thanks+" · "+job.reference;
 const rows=team?Object.entries(fieldNames).flatMap(([key,label])=>{
  const v=p[key]; if(v===undefined||v===null||v===""||v===false)return [];
  return [label+": "+(v===true?"Да":String(v))];
 }):[l.received,l.reference+": "+job.reference,l[job.kind]];
 const link=team?getSiteOrigin()+(job.kind==="rental"?"/admin/workspace/rental-requests":job.kind==="service"?"/admin/workspace/services/requests":"/admin/workspace/email-center"):"";
 const text=[team?subject:l.thanks,...rows,...(link?[l.open+": "+link]:[]),"STAIGER BG"].join("\n\n");
 const html='<!doctype html><html><body style="margin:0;background:#f1f4f7;font-family:Arial,sans-serif;color:#182b3d">'+
  '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 10px">'+
  '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#fff">'+
  '<tr><td style="padding:22px;border-bottom:4px solid #D71920"><img src="cid:staiger-logo" width="200" alt="STAIGER BG" style="display:block;border:0;width:200px;height:auto"></td></tr>'+
  '<tr><td style="padding:24px"><h1 style="font-size:22px;color:#082D58">'+esc(team?subject:l.thanks)+'</h1>'+
  rows.map(row=>'<p style="font-size:15px;line-height:1.5">'+esc(row).replace(/\r?\n/g,"<br>")+'</p>').join("")+
  (link?'<p><a style="color:#082D58;font-weight:bold" href="'+esc(link)+'">'+esc(l.open)+'</a></p>':"")+
  '</td></tr><tr><td style="padding:16px 24px;border-top:1px solid #ddd;color:#526579">STAIGER BG</td></tr></table></td></tr></table></body></html>';
 return {from:"STAIGER BG <"+from+">",to:[recipient],...(team&&service?{cc:["office@steiger-bg.com"]}:{}),
  reply_to:team&&validEmail(mail)?mail:service?"service@steiger-bg.com":"office@steiger-bg.com",
  subject,text,html,attachments:[{filename:"staiger-bg.png",content:staigerLogoBase64,content_id:"staiger-logo"}]};
}
