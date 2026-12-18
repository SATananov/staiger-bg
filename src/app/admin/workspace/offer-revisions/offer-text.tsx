"use client";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";

const labels:Record<string,readonly [string,string,string]>={
 "Редактирай офертата":["Edit offer","Επεξεργασία προσφοράς","Uredi ponudu"],
 "Редакция на търговска оферта":["Edit commercial offer","Επεξεργασία εμπορικής προσφοράς","Uređivanje komercijalne ponude"],
 "Публикувани стойности":["Published values","Δημοσιευμένες τιμές","Objavljene vrednosti"],
 "Не е посочен":["Not specified","Δεν έχει οριστεί","Nije navedeno"],
 "Не е определено":["Unknown","Άγνωστο","Nepoznato"],
 "Наличен":["Available","Διαθέσιμο","Dostupno"],
 "Резервиран":["Reserved","Κρατημένο","Rezervisano"],
 "Отдаден под наем":["Rented","Μισθωμένο","Iznajmljeno"],
 "Неналичен":["Unavailable","Μη διαθέσιμο","Nedostupno"],
 "Продаден":["Sold","Πωλημένο","Prodato"],
 "Оттеглен":["Withdrawn","Αποσυρμένο","Povučeno"],
 "Включен":["Included","Περιλαμβάνεται","Uključen"],
 "Не е включен":["Excluded","Δεν περιλαμβάνεται","Nije uključen"],
};
function translated(text:string,locale:string,fallback:(s:string)=>string){
 const i=locale==="en"?0:locale==="el"?1:locale==="sr"?2:-1;
 return i===0&&labels[text]?labels[text][0]:i===1&&labels[text]?labels[text][1]:i===2&&labels[text]?labels[text][2]:fallback(text);
}
export function OfferText({text}:{text:string}){
 const {locale,t}=useAdminLocale();
 return <>{translated(text,locale,t)}</>;
}
export function OfferOption({text,value}:{text:string;value:string}){
 const {locale,t}=useAdminLocale();
 return <option value={value}>{translated(text,locale,t)}</option>;
}
