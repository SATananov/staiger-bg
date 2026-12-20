export type CountryCode="BG"|"GR"|"RS";
export type City={id:string;bg:string;name:string;lat:number;lon:number};
const city=(id:string,bg:string,name:string,lat:number,lon:number):City=>({id,bg,name,lat,lon});
// Approximate city centres, for indicative road distances.
export const transportCities:Record<CountryCode,readonly City[]>={
 BG:[
  city("sofia","София","Sofia",42.6977,23.3219),city("plovdiv","Пловдив","Plovdiv",42.1354,24.7453),
  city("varna","Варна","Varna",43.2141,27.9147),city("burgas","Бургас","Burgas",42.5048,27.4626),
  city("ruse","Русе","Ruse",43.8356,25.9657),city("stara-zagora","Стара Загора","Stara Zagora",42.4258,25.6345),
  city("pleven","Плевен","Pleven",43.417,24.606),city("sliven","Сливен","Sliven",42.6858,26.3292),
  city("dobrich","Добрич","Dobrich",43.5726,27.8273),city("shumen","Шумен","Shumen",43.2706,26.9229),
  city("pernik","Перник","Pernik",42.6,23.0369),city("haskovo","Хасково","Haskovo",41.9344,25.5556),
  city("kardzhali","Кърджали","Kardzhali",41.6501,25.3725),city("blagoevgrad","Благоевград","Blagoevgrad",42.0209,23.0943),
  city("veliko-tarnovo","Велико Търново","Veliko Tarnovo",43.0757,25.6172),city("vidin","Видин","Vidin",43.9901,22.8712),
  city("vratsa","Враца","Vratsa",43.21,23.5625),city("montana","Монтана","Montana",43.4125,23.225),
  city("gabrovo","Габрово","Gabrovo",42.8747,25.3342),city("lovech","Ловеч","Lovech",43.136,24.7155),
  city("razgrad","Разград","Razgrad",43.5333,26.5167),city("silistra","Силистра","Silistra",44.1167,27.2667),
  city("targovishte","Търговище","Targovishte",43.2517,26.5792),city("yambol","Ямбол","Yambol",42.4842,26.5033),
  city("pazardzhik","Пазарджик","Pazardzhik",42.1928,24.3336),city("smolyan","Смолян","Smolyan",41.5744,24.7122),
  city("kyustendil","Кюстендил","Kyustendil",42.2839,22.6911),city("sevl-q","Севлиево","Sevlievo",43.0269,25.1139)
 ],
 GR:[
  city("athens","Атина","Athens",37.9838,23.7275),city("thessaloniki","Солун","Thessaloniki",40.6401,22.9444),
  city("kavala","Кавала","Kavala",40.9396,24.4019),city("alexandroupoli","Александруполис","Alexandroupoli",40.8457,25.8739),
  city("komotini","Комотини","Komotini",41.1172,25.4053),city("serres","Серес","Serres",41.0856,23.5497),
  city("larissa","Лариса","Larissa",39.639,22.4191),city("patras","Патра","Patras",38.2466,21.7346),
  city("volos","Волос","Volos",39.361,22.942),city("ioannina","Йоанина","Ioannina",39.665,20.8537),
  city("drama","Драма","Drama",41.1497,24.1477),city("kozani","Козани","Kozani",40.3006,21.7886)
 ],
 RS:[
  city("belgrade","Белград","Belgrade",44.7866,20.4489),city("nis","Ниш","Niš",43.3209,21.8958),
  city("novi-sad","Нови Сад","Novi Sad",45.2671,19.8335),city("kragujevac","Крагуевац","Kragujevac",44.0128,20.9114),
  city("pirot","Пирот","Pirot",43.1536,22.5861),city("subotica","Суботица","Subotica",46.1,19.6672),
  city("leskovac","Лесковац","Leskovac",42.9981,21.9461),city("kraljevo","Кралево","Kraljevo",43.7233,20.6872),
  city("cacak","Чачак","Čačak",43.8914,20.3497),city("zajecar","Зайчар","Zaječar",43.9033,22.2642),
  city("vranje","Враня","Vranje",42.5514,21.8974),city("uzice","Ужице","Užice",43.8586,19.8483)
 ]
};
export const countryCodes:CountryCode[]=["BG","GR","RS"];
export function findTransportCity(country:string,id:string):City|undefined {
 return countryCodes.includes(country as CountryCode)?transportCities[country as CountryCode].find(c=>c.id===id):undefined;
}
