import type { ContactInformation, Service } from "@/types/equipment";
export const contacts: ContactInformation = {
  salesPhone: "+359 888 921063", rentalsPhone: "+359 888 840682",
  servicePhone: "+359 884 517193", mobileServicePhone: "+359 886 011689",
  officeEmail: "office@steiger-bg.com", serviceEmail: "service@steiger-bg.com",
  locations: [{name:"София"},{name:"Кърджали"}],
};
export const services: Service[] = [
  {id:"service",title:"Сервиз",description:"Ремонт и поддръжка на повдигателни съоръжения.",href:"/service"},
  {id:"mobile-service",title:"Мобилен сервиз",description:"Сервизно обслужване на място.",href:"/service/mobile"},
  {id:"transport",title:"Специализиран транспорт",description:"Транспортни решения за техника и товари.",href:"/transport"},
];
