export const CALENDAR_ACCESS_KEYS: readonly string[] = ["calendar.read","calendar.manage","calendar.complete","calendar.bulk"];
export const CALENDAR_ACCESS_LABELS = ["Преглед","Промяна на календарни записи","Приключване на записи","Групово задаване на наличност"];
export type CalendarAccess = {manage:boolean;complete:boolean;bulk:boolean};
