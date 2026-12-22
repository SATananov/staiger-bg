import type {RentalKind} from "@/lib/admin/rental-documents";
export type DirectoryPerson={id:string;name:string;title:string};
export type AssignmentRole="prepared"|"handed"|"received"|"technician"|"inspector"|"approved"|"operator"|"transport";
export type DocumentAssignment=DirectoryPerson & {role:AssignmentRole;start:string;end:string;shift:string;shift_code?:string};
const roles:AssignmentRole[]=["prepared","handed","received","technician","inspector","approved","operator","transport"];
export const roleLabels={
 bg:["Изготвил","Предал","Приел","Сервизен техник","Проверил","Одобрил","Оператор","Транспортен отговорник"],
 en:["Prepared by","Handed over by","Received by","Service technician","Inspected by","Approved by","Operator","Transport coordinator"],
 el:["Συντάχθηκε από","Παραδόθηκε από","Παραλήφθηκε από","Τεχνικός","Ελέγχθηκε από","Εγκρίθηκε από","Χειριστής","Υπεύθυνος μεταφοράς"],
 sr:["Sastavio","Predao","Primio","Servisni tehničar","Proverio","Odobrio","Operater","Odgovorni za transport"]
};
export function roleLabel(role:AssignmentRole,language:string){
 const key=language.slice(0,2) as keyof typeof roleLabels;
 return (roleLabels[key]??roleLabels.bg)[roles.indexOf(role)]??role;
}
export function rolesFor(kind:RentalKind):AssignmentRole[]{
 const specific:Partial<Record<RentalKind,AssignmentRole[]>>={
  contract:["operator"],handover:["handed","received","operator"],return:["handed","received","inspector","operator"],
  transport:["transport","handed","received"],damage:["inspector","technician"],downtime:["technician","inspector"],
  replacement:["handed","received","technician","operator"],accessories:["handed","received"],
  incident:["inspector","technician"],extension:["operator"],settlement:["operator"]
 };
 return ["prepared",...(specific[kind]??[]),"approved"];
}
