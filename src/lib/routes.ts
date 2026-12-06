import type { Locale } from "@/config/locales";
export const navigation = [
  {key:"home",href:""},{key:"sales",href:"/sales"},{key:"rentals",href:"/rentals"},
  {key:"service",href:"/service"},{key:"transport",href:"/transport"},{key:"projects",href:"/projects"},
  {key:"about",href:"/about"},{key:"contacts",href:"/contacts"},
] as const;
export const hrefFor = (locale: Locale, path: string) => `/${locale}${path}`;
