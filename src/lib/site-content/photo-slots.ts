import type {PageLocale} from "./model";
export const photoSlots=["office","service","transport"] as const;
export type PhotoSlot=typeof photoSlots[number];
export const isPhotoSlot=(v:string):v is PhotoSlot=>(photoSlots as readonly string[]).includes(v);
export const photoKeyPattern=/^about\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
export const photoLabels:Record<PageLocale,Record<PhotoSlot,string>>={
 bg:{office:"Офис",service:"Собствен сервиз",transport:"Специализиран транспорт"},
 en:{office:"Office",service:"Our service facility",transport:"Specialist transport"},
 el:{office:"Γραφείο",service:"Συνεργείο",transport:"Εξειδικευμένες μεταφορές"},
 sr:{office:"Kancelarija",service:"Naš servis",transport:"Specijalizovani transport"}
};
