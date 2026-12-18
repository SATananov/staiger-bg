import type {Locale} from "@/config/locales";
import {translateAdmin} from "./admin-translations";
const labels:Record<string,{en:string;el:string;sr:string}>={
 "Клиентски оферти":{en:"Customer quotations",el:"Προσφορές πελατών",sr:"Ponude klijentima"},
 "Нова клиентска оферта":{en:"New customer quotation",el:"Νέα προσφορά πελάτη",sr:"Nova ponuda klijentu"},
 "Последните 100 записани оферти.":{en:"Latest 100 saved quotations.",el:"Οι τελευταίες 100 προσφορές.",sr:"Poslednjih 100 ponuda."},
 "Няма записани оферти.":{en:"No saved quotations.",el:"Δεν υπάρχουν προσφορές.",sr:"Nema sačuvanih ponuda."},
 "Офертата временно не е достъпна.":{en:"Quotation unavailable.",el:"Η προσφορά δεν είναι διαθέσιμη.",sr:"Ponuda nije dostupna."},
 "Търси клиент":{en:"Search customers",el:"Αναζήτηση πελάτη",sr:"Pretraži klijente"},
 "Код на оферта":{en:"Offer code",el:"Κωδικός προσφοράς",sr:"Kod ponude"},
 "Изберете клиент":{en:"Select customer",el:"Επιλέξτε πελάτη",sr:"Izaberite klijenta"},
 "Машина / оферта":{en:"Machine / offer",el:"Μηχάνημα / προσφορά",sr:"Mašina / ponuda"},
 "Изберете оферта":{en:"Select offer",el:"Επιλέξτε προσφορά",sr:"Izaberite ponudu"},
 "Език на документа":{en:"Document language",el:"Γλώσσα εγγράφου",sr:"Jezik dokumenta"},
 "Създай чернова":{en:"Create draft",el:"Δημιουργία πρόχειρου",sr:"Napravi nacrt"},
 "Назад към клиентските оферти":{en:"Back to customer quotations",el:"Πίσω στις προσφορές",sr:"Nazad na ponude"},
 "Преглед / PDF":{en:"Preview / PDF",el:"Προεπισκόπηση / PDF",sr:"Pregled / PDF"},
 "Търговски условия":{en:"Commercial terms",el:"Εμπορικοί όροι",sr:"Komercijalni uslovi"},
 "Единична цена":{en:"Unit price",el:"Τιμή μονάδας",sr:"Jedinična cena"},
 "ДДС (сума)":{en:"VAT amount",el:"Ποσό ΦΠΑ",sr:"Iznos PDV"},
 "Условия и бележки":{en:"Terms and notes",el:"Όροι και σημειώσεις",sr:"Uslovi i napomene"},
 "Завърши офертата":{en:"Finalize quotation",el:"Οριστικοποίηση",sr:"Zaključi ponudu"},
 "Завършването заключва записаните условия. Проверете PDF прегледа преди това.":{en:"Finalization locks saved terms. Review the PDF first.",el:"Η οριστικοποίηση κλειδώνει τους όρους. Ελέγξτε πρώτα το PDF.",sr:"Zaključivanje zaključava uslove. Prvo proverite PDF."},
 "Нетна цена без ДДС. Транспортът и сумата на ДДС се въвеждат ръчно.":{en:"Net price excluding VAT. Enter transport and VAT amount manually.",el:"Καθαρή τιμή χωρίς ΦΠΑ. Συμπληρώστε μεταφορά και ΦΠΑ χειροκίνητα.",sr:"Neto cena bez PDV. Prevoz i iznos PDV unesite ručno."}
};
export function quoteUi(locale:Locale,text:string):string{
 return locale!=="bg"&&labels[text]?labels[text][locale]:translateAdmin(locale,text);
}
