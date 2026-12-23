export const serviceChecks = {
 oil_level:"Проверка на нивото на двигателя",
 oil_change:"Смяна на двигателно масло",
 oil_filter:"Смяна на маслен филтър",
 air_filter:"Проверка / смяна на въздушен филтър",
 fuel_filter:"Проверка / смяна на горивен филтър",
 hydraulic_level:"Проверка на хидравличното масло",
 hydraulic_system:"Проверка на хидравличната система",
 hydraulic_oil:"Смяна на хидравлично масло",
 hydraulic_filter:"Смяна на хидравличен филтър",
 leaks:"Проверка за течове",
 cooling:"Проверка на охладителната система",
 battery:"Проверка на акумулатора и зареждането",
 electrical:"Проверка на електрическата система",
 lubrication:"Гресиране на точките за смазване",
 brakes:"Проверка на спирачките",
 tires_tracks:"Проверка на гуми / вериги",
 controls:"Проверка на управление и аварийно спиране",
 structure:"Оглед на конструкцията и закрепванията",
 safety:"Проверка на защитите и сигнализацията",
 functional:"Функционална проба",
 cleaning:"Почистване и финален оглед"
} as const;
export type ServiceCheck={key:string;label:string;done:boolean;date:string;note:string;technician_id?:string;technician_name?:string};
