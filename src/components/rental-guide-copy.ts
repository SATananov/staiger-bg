export const sampleKinds=["offer","contract","handover","return","extension","transport"] as const;
export type SampleKind=typeof sampleKinds[number];
type Copy={title:string;lead:string;steps:string[];examples:string;notice:string;view:string;back:string;print:string;sample:string;fields:string[];values:string[];documents:[string,string][]};
export const rentalGuideCopy:Record<"bg"|"en"|"el"|"sr",Copy>={
 bg:{title:"Как протича наемът",lead:"От избора на машина до връщането ѝ — вижте стъпките и примерните документи.",
 steps:["Изберете машина и изпратете запитване.","Получете оферта и потвърдете условията.","Подпишете договор и приемете машината с протокол.","При връщане оформете протокол за състоянието."],
 examples:"Примерни документи",notice:"Образците са илюстративни, с измислени данни. Конкретните условия се уточняват в офертата и договора.",
 view:"Виж примера",back:"Към ръководството за наем",print:"Печат / запази като PDF",sample:"Примерен документ — без правно действие",
 fields:["Референция","Клиент","Машина","Период","Бележка"],values:["DEMO-001","Примерна фирма ООД","Примерна платформа","01.03–05.03.2030","Примерни данни"],
 documents:[["Оферта за наем","Машина, срок и предложена цена."],["Договор за наем","Страни, период и договорени условия."],["Протокол за предаване","Състояние и принадлежности при приемане."],["Протокол за връщане","Състояние при връщане."],["Анекс за удължаване","Промяна на договорения срок."],["Транспортен протокол","Маршрут и предаване при транспорт."]]},
 en:{title:"How renting works",lead:"From selecting a machine to returning it, explore the steps and sample documents.",
 steps:["Choose a machine and send an enquiry.","Receive an offer and confirm the terms.","Sign the agreement and accept the machine with a handover record.","Record the machine’s condition on return."],
 examples:"Sample documents",notice:"These examples use fictional data and are for illustration. Specific terms are agreed in the offer and contract.",
 view:"View sample",back:"Back to rental guide",print:"Print / save as PDF",sample:"Illustrative document — non-binding",
 fields:["Reference","Customer","Machine","Period","Notes"],values:["DEMO-001","Example Company Ltd.","Example platform","01.03–05.03.2030","Fictional data"],
 documents:[["Rental offer","Machine, period and proposed price."],["Rental agreement","Parties, period and agreed terms."],["Handover record","Condition and accessories at handover."],["Return record","Condition on return."],["Extension addendum","Change to the agreed period."],["Transport record","Route and delivery details."]]},
 el:{title:"Πώς λειτουργεί η μίσθωση",lead:"Από την επιλογή του μηχανήματος έως την επιστροφή του, δείτε τα βήματα και τα δείγματα εγγράφων.",
 steps:["Επιλέξτε μηχάνημα και στείλτε αίτημα.","Λάβετε προσφορά και επιβεβαιώστε τους όρους.","Υπογράψτε τη σύμβαση και παραλάβετε με πρωτόκολλο.","Καταγράψτε την κατάσταση κατά την επιστροφή."],
 examples:"Δείγματα εγγράφων",notice:"Τα δείγματα περιέχουν φανταστικά στοιχεία. Οι συγκεκριμένοι όροι συμφωνούνται στην προσφορά και τη σύμβαση.",
 view:"Δείτε το δείγμα",back:"Επιστροφή στον οδηγό",print:"Εκτύπωση / αποθήκευση PDF",sample:"Ενδεικτικό έγγραφο — μη δεσμευτικό",
 fields:["Αναφορά","Πελάτης","Μηχάνημα","Περίοδος","Σημειώσεις"],values:["DEMO-001","Ενδεικτική εταιρεία","Ενδεικτική πλατφόρμα","01.03–05.03.2030","Φανταστικά στοιχεία"],
 documents:[["Προσφορά μίσθωσης","Μηχάνημα, διάρκεια και τιμή."],["Σύμβαση μίσθωσης","Μέρη, περίοδος και όροι."],["Πρωτόκολλο παράδοσης","Κατάσταση και εξαρτήματα."],["Πρωτόκολλο επιστροφής","Κατάσταση κατά την επιστροφή."],["Πρόσθετη πράξη παράτασης","Αλλαγή της διάρκειας."],["Πρωτόκολλο μεταφοράς","Διαδρομή και παράδοση."]]},
 sr:{title:"Kako funkcioniše najam",lead:"Od izbora mašine do vraćanja, pogledajte korake i primere dokumenata.",
 steps:["Izaberite mašinu i pošaljite upit.","Primite ponudu i potvrdite uslove.","Potpišite ugovor i preuzmite mašinu uz zapisnik.","Zabeležite stanje prilikom vraćanja."],
 examples:"Primeri dokumenata",notice:"Primeri sadrže izmišljene podatke i služe za ilustraciju. Konkretni uslovi se dogovaraju ponudom i ugovorom.",
 view:"Pogledaj primer",back:"Nazad na vodič",print:"Štampaj / sačuvaj kao PDF",sample:"Primer dokumenta — bez pravnog dejstva",
 fields:["Referenca","Klijent","Mašina","Period","Napomena"],values:["DEMO-001","Primer firma","Primer platforme","01.03–05.03.2030","Izmišljeni podaci"],
 documents:[["Ponuda za najam","Mašina, rok i cena."],["Ugovor o najmu","Strane, period i uslovi."],["Zapisnik o predaji","Stanje i pribor pri preuzimanju."],["Zapisnik o vraćanju","Stanje pri vraćanju."],["Aneks o produženju","Promena ugovorenog roka."],["Transportni zapisnik","Ruta i predaja."]]}
};

