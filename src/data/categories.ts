import type { EquipmentCategory } from "@/types/equipment";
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
