export const replyLanguages=["bg","en","el","sr"] as const;
export type ReplyLanguage=typeof replyLanguages[number];
export const replyLanguageNames:Record<ReplyLanguage,string>={bg:"Български",en:"English",el:"Ελληνικά",sr:"Srpski"};
const locales:Record<ReplyLanguage,string>={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"};
export function asReplyLanguage(value:unknown):ReplyLanguage{
 return replyLanguages.includes(value as ReplyLanguage)?value as ReplyLanguage:"bg";
}
export function replyDate(value:string,language:ReplyLanguage):string{
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 if(!match)return value;
 return new Intl.DateTimeFormat(locales[language],{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"})
  .format(new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]))));
}
const rental={
 bg:{subject:(code:string)=>"Предложение за наем · "+code,hello:(name:string)=>"Здравейте, "+name+",",offer:(code:string,a:string,b:string)=>"Можем да предложим наем на машина "+code+" за периода "+a+" – "+b+".\nМоля, потвърдете дали периодът е удобен за Вас.",sign:"Поздрави,\nЕкипът на STAIGER BG"},
 en:{subject:(code:string)=>"Rental proposal · "+code,hello:(name:string)=>"Hello, "+name+",",offer:(code:string,a:string,b:string)=>"We can offer machine "+code+" for the period "+a+" – "+b+".\nPlease confirm whether these dates work for you.",sign:"Kind regards,\nThe STAIGER BG team"},
 el:{subject:(code:string)=>"Πρόταση ενοικίασης · "+code,hello:(name:string)=>"Γεια σας, "+name+",",offer:(code:string,a:string,b:string)=>"Μπορούμε να σας προσφέρουμε το μηχάνημα "+code+" για την περίοδο "+a+" – "+b+".\nΠαρακαλούμε επιβεβαιώστε αν οι ημερομηνίες σας εξυπηρετούν.",sign:"Με εκτίμηση,\nΗ ομάδα STAIGER BG"},
 sr:{subject:(code:string)=>"Ponuda za najam · "+code,hello:(name:string)=>"Poštovani/a "+name+",",offer:(code:string,a:string,b:string)=>"Možemo da ponudimo mašinu "+code+" za period od "+a+" do "+b+".\nMolimo vas da potvrdite da li vam ovaj period odgovara.",sign:"Srdačan pozdrav,\nTim STAIGER BG"}
};
const service={
 bg:{subject:(number:string)=>"Сервизно посещение · "+number,hello:(name:string)=>"Здравейте, "+name+",",offer:(date:string,time:string)=>"Можем да извършим сервизното посещение на "+date+(time?" от "+time+" ч.":"")+".\nМоля, потвърдете дали предложението е удобно за Вас.",sign:"Поздрави,\nСервизен екип на STAIGER BG"},
 en:{subject:(number:string)=>"Service visit · "+number,hello:(name:string)=>"Hello, "+name+",",offer:(date:string,time:string)=>"We can arrange the service visit on "+date+(time?" at "+time:".")+"\nPlease confirm whether this time works for you.",sign:"Kind regards,\nThe STAIGER BG service team"},
 el:{subject:(number:string)=>"Επίσκεψη σέρβις · "+number,hello:(name:string)=>"Γεια σας, "+name+",",offer:(date:string,time:string)=>"Μπορούμε να πραγματοποιήσουμε την επίσκεψη σέρβις στις "+date+(time?" στις "+time:".")+"\nΠαρακαλούμε επιβεβαιώστε αν σας εξυπηρετεί.",sign:"Με εκτίμηση,\nΗ ομάδα σέρβις STAIGER BG"},
 sr:{subject:(number:string)=>"Servisna poseta · "+number,hello:(name:string)=>"Poštovani/a "+name+",",offer:(date:string,time:string)=>"Možemo da obavimo servisnu posetu "+date+(time?" u "+time:".")+"\nMolimo vas da potvrdite da li vam termin odgovara.",sign:"Srdačan pozdrav,\nServisni tim STAIGER BG"}
};
export function rentalReplyText(language:ReplyLanguage,name:string,code:string,start:string,end:string){
 const c=rental[language],a=replyDate(start,language),b=replyDate(end,language);
 return {subject:c.subject(code),message:c.hello(name)+"\n\n"+c.offer(code,a,b)+"\n\n"+c.sign};
}
export function serviceReplyText(language:ReplyLanguage,name:string,number:string,date:string,time:string){
 const c=service[language];
 return {subject:c.subject(number),message:c.hello(name)+"\n\n"+c.offer(replyDate(date,language),time)+"\n\n"+c.sign};
}
