import type {Locale} from "@/config/locales";
import type {SampleKind} from "./rental-guide-copy";
export const sampleDetails:Record<Locale,Record<SampleKind,[string,string][]>>={
 bg:{
 offer:[["Наемна цена","100 EUR / ден (пример)"],["Транспорт","По договаряне"],["Валидност","До 25.02.2030"] ],
 contract:[["Наемодател","Примерен доставчик"],["Наемател","Примерна фирма ООД"],["Плащане","По договорените условия"],["Представители","Място за подписи на двете страни"]],
 handover:[["Моточасове","120 h (пример)"],["Гориво","¾"],["Състояние","Описва се при предаване"],["Принадлежности","Списък при приемане"]],
 return:[["Моточасове","145 h (пример)"],["Състояние","Описва се при връщане"],["Разлики","Отбелязват се при оглед"]],
 extension:[["Нов край на наема","08.03.2030"],["Условия","Уточняват се между страните"]],
 transport:[["Маршрут","Примерен склад – обект"],["Предаване","Дата и подпис при доставка"]]},
 en:{
 offer:[["Rental rate","EUR 100 / day (example)"],["Transport","By agreement"],["Valid until","25 Feb 2030"]],
 contract:[["Lessor","Example supplier"],["Lessee","Example Company Ltd."],["Payment","As agreed"],["Representatives","Space for both signatures"]],
 handover:[["Operating hours","120 h (example)"],["Fuel","¾"],["Condition","Recorded at handover"],["Accessories","List at handover"]],
 return:[["Operating hours","145 h (example)"],["Condition","Recorded on return"],["Differences","Recorded during inspection"]],
 extension:[["New end date","08 Mar 2030"],["Terms","Agreed between the parties"]],
 transport:[["Route","Example depot – site"],["Delivery","Date and signature on delivery"]]},
 el:{
 offer:[["Τιμή μίσθωσης","100 EUR / ημέρα (παράδειγμα)"],["Μεταφορά","Κατόπιν συμφωνίας"],["Ισχύς","25.02.2030"]],
 contract:[["Εκμισθωτής","Ενδεικτικός προμηθευτής"],["Μισθωτής","Ενδεικτική εταιρεία"],["Πληρωμή","Όπως συμφωνήθηκε"],["Εκπρόσωποι","Θέση υπογραφών"]],
 handover:[["Ώρες λειτουργίας","120 h (παράδειγμα)"],["Καύσιμο","¾"],["Κατάσταση","Καταγράφεται στην παράδοση"],["Εξαρτήματα","Κατάλογος κατά την παραλαβή"]],
 return:[["Ώρες λειτουργίας","145 h (παράδειγμα)"],["Κατάσταση","Καταγράφεται στην επιστροφή"],["Διαφορές","Καταγράφονται στον έλεγχο"]],
 extension:[["Νέα λήξη","08.03.2030"],["Όροι","Κατόπιν συμφωνίας"]],
 transport:[["Διαδρομή","Ενδεικτική αποθήκη – έργο"],["Παράδοση","Ημερομηνία και υπογραφή"]]},
 sr:{
 offer:[["Cena najma","100 EUR / dan (primer)"],["Prevoz","Po dogovoru"],["Važi do","25.02.2030"]],
 contract:[["Zakupodavac","Primer dobavljača"],["Zakupac","Primer firma"],["Plaćanje","Po dogovoru"],["Predstavnici","Mesto za potpise obe strane"]],
 handover:[["Radni sati","120 h (primer)"],["Gorivo","¾"],["Stanje","Beleži se pri predaji"],["Pribor","Spisak pri preuzimanju"]],
 return:[["Radni sati","145 h (primer)"],["Stanje","Beleži se pri vraćanju"],["Razlike","Beleže se pri pregledu"]],
 extension:[["Novi kraj najma","08.03.2030"],["Uslovi","Po dogovoru"]],
 transport:[["Ruta","Primer skladišta – gradilište"],["Isporuka","Datum i potpis"]]}
};

