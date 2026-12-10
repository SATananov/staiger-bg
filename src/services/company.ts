import type { ContactInformation, Service } from "@/types/equipment";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
export const contacts: ContactInformation = {
  salesPhone: "+359 888 921063", rentalsPhone: "+359 888 840682",
  servicePhone: "+359 884 517193", mobileServicePhone: "+359 886 011689",
  officeEmail: "office@steiger-bg.com", serviceEmail: "service@steiger-bg.com",
  locations: [{name:"София"},{name:"Кърджали"}],
};
const serviceRoutes: Pick<Service, "id" | "href">[] = [
  {id:"service",href:"/service"},
  {id:"mobile-service",href:"/service/mobile"},
  {id:"transport",href:"/transport"},
];
export const servicesFor = (locale: Locale): Service[] => {
  const t=getDictionary(locale);
  return serviceRoutes.map((service) => ({
    ...service,
    title: service.id === "service" ? t.nav.service : service.id === "mobile-service" ? t.pages.mobileService : t.pages.transport,
    description: service.id === "service" ? t.pages.serviceDescription : service.id === "mobile-service" ? t.pages.mobileServiceDescription : t.pages.transportDescription,
  }));
};
