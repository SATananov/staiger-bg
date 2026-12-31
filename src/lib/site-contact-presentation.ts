import type {SiteSettings} from "./site-settings";
export type ContactDepartment="sales"|"rentals"|"service"|"transport";
export function contactRecipient(contacts:SiteSettings["contacts"],department:ContactDepartment):string {
 return department==="service"?contacts.serviceEmail:contacts.officeEmail;
}
export function telephoneHref(phone:string):string {
 return "tel:"+phone.replace(/\s/g,"");
}
