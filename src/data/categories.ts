import type { EquipmentCategory } from "@/types/equipment";
import type { Locale } from "@/config/locales";
export const translatedNames: Record<string, Record<Locale, string>> = {
  "mobile-cranes": { bg:"Автокранове", en:"Mobile cranes", el:"Κινητοί γερανοί", sr:"Auto-dizalice" },
  "truck-mounted-platforms": { bg:"Автовишки", en:"Truck-mounted platforms", el:"Καλαθοφόρα οχήματα", sr:"Kamionske platforme" },
  "self-propelled-boom-lifts": { bg:"Самоходни вишки", en:"Self-propelled boom lifts", el:"Αυτοκινούμενες αρθρωτές πλατφόρμες", sr:"Samohodne zglobne platforme" },
  "scissor-lifts": { bg:"Ножични платформи", en:"Scissor lifts", el:"Ψαλιδωτές πλατφόρμες", sr:"Makazaste platforme" },
  "trailer-mounted-platforms": { bg:"Вишки на ремаркета", en:"Trailer-mounted platforms", el:"Ρυμουλκούμενες πλατφόρμες", sr:"Platforme na prikolici" },
  "tracked-platforms": { bg:"Верижни самоходни вишки", en:"Tracked platforms", el:"Ερπυστριοφόρες πλατφόρμες", sr:"Platforme na gusenicama" },
  telehandlers: { bg:"Телескопични товарачи", en:"Telehandlers", el:"Τηλεσκοπικοί φορτωτές", sr:"Telehendleri" },
  forklifts: { bg:"Мотокари", en:"Forklifts", el:"Περονοφόρα", sr:"Viljuškari" },
  "heavy-transport": { bg:"Тежък и извънгабаритен транспорт", en:"Heavy and oversized transport", el:"Μεταφορά βαρέων και υπερμεγεθών φορτίων", sr:"Prevoz teških i vangabaritnih tereta" },
  "forklifts-and-other": { bg:"Мотокари и други", en:"Forklifts and other equipment", el:"Περονοφόρα και λοιπός εξοπλισμός", sr:"Viljuškari i ostala oprema" },
  trucks: { bg:"Камиони", en:"Trucks", el:"Φορτηγά", sr:"Kamioni" },
  tractors: { bg:"Влекачи", en:"Tractor units", el:"Τράκτορες", sr:"Tegljači" },
  trailers: { bg:"Ремаркета и полуремаркета", en:"Trailers and semi-trailers", el:"Ρυμουλκούμενα και ημιρυμουλκούμενα", sr:"Prikolice i poluprikolice" },
  excavators: { bg:"Багери", en:"Excavators", el:"Εκσκαφείς", sr:"Bageri" },
  compressors: { bg:"Компресори", en:"Compressors", el:"Συμπιεστές", sr:"Kompresori" },
  "cars-and-suvs": { bg:"Коли и джипове", en:"Cars and SUVs", el:"Αυτοκίνητα και SUV", sr:"Automobili i SUV vozila" },
  vans: { bg:"Бусове", en:"Vans", el:"Βαν", sr:"Kombiji" },
  containers: { bg:"Контейнери", en:"Containers", el:"Κοντέινερ", sr:"Kontejneri" },
};
const rentals = [
  ["19","mobile-cranes","Автокранове"],["1","truck-mounted-platforms","Автовишки"],
  ["2","self-propelled-boom-lifts","Самоходни вишки"],["3","scissor-lifts","Ножични платформи"],
  ["4","trailer-mounted-platforms","Вишки на ремаркета"],["16","tracked-platforms","Верижни самоходни вишки"],
  ["5","telehandlers","Телескопични товарачи"],["6","forklifts","Мотокари"],
  ["7","heavy-transport","Тежък и извънгабаритен транспорт"],
] as const;
const sales = [
  ...rentals.slice(0,6),["15","forklifts-and-other","Мотокари и други"],["8","trucks","Камиони"],
  ["9","tractors","Влекачи"],["10","trailers","Ремаркета/ полуремаркета"],["11","excavators","Багери"],
  ["12","compressors","Компресори"],["14","cars-and-suvs","Коли/ джипове"],["25","vans","Бусове"],["13","containers","Контейнери"],
] as const;
export const rentalCategories: EquipmentCategory[] = rentals.map(([id,slug,name])=>({id,slug,name,kind:"rentals",sourceUrl:`https://steiger-bg.com/for-rent/category/${id}`}));
export const salesCategories: EquipmentCategory[] = sales.map(([id,slug,name])=>({id,slug,name,kind:"sales",sourceUrl:`https://steiger-bg.com/for-sale/category/${id}`}));
export const localizeCategory = (category: EquipmentCategory, locale: Locale): EquipmentCategory => ({
  ...category,
  name: translatedNames[category.slug]?.[locale] ?? category.name,
});
