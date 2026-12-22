import type {CalendarStatus} from "./machine-calendar";

export const availabilityColors:Record<CalendarStatus|"unknown",string> = {
  available:"#22865a", rented:"#bb1924", reserved:"#b77913", repair:"#7546b8",
  sold:"#475569", planned:"#64748b", closed:"#64748b", unknown:"#8795a5"
};
