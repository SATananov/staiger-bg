export const SHIFT_CODES=["first","second","third","schedule","none"] as const;
export type ShiftCode=typeof SHIFT_CODES[number];
const labels={
 bg:{first:"Първа смяна",second:"Втора смяна",third:"Трета смяна",schedule:"По график",none:"Без смяна",choose:"Изберете смяна",note:"Бележка"},
 en:{first:"First shift",second:"Second shift",third:"Third shift",schedule:"Scheduled",none:"No shift",choose:"Select shift",note:"Note"},
 el:{first:"Πρώτη βάρδια",second:"Δεύτερη βάρδια",third:"Τρίτη βάρδια",schedule:"Βάσει προγράμματος",none:"Χωρίς βάρδια",choose:"Επιλέξτε βάρδια",note:"Σημείωση"},
 sr:{first:"Prva smena",second:"Druga smena",third:"Treća smena",schedule:"Po rasporedu",none:"Bez smene",choose:"Izaberite smenu",note:"Beleška"}
};
export function shiftWords(language:string){
 return labels[language.slice(0,2) as keyof typeof labels]??labels.bg;
}
export function shiftLabel(code:string|undefined,language:string):string{
 return code&&SHIFT_CODES.includes(code as ShiftCode)?shiftWords(language)[code as ShiftCode]:"";
}
