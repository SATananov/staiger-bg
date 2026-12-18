export function machineLabels(language:string) {
 const labels:Record<string,{machine:string;title:string;model:string;maker:string;code:string;inventory:string;missing:string}>={
  bg:{machine:"Данни за машината",title:"Наименование",model:"Модел",maker:"Производител",code:"Код на оферта",inventory:"Инвентарен номер",missing:"Не е посочено"},
  en:{machine:"Machine details",title:"Title",model:"Model",maker:"Manufacturer",code:"Offer code",inventory:"Inventory number",missing:"Not specified"},
  el:{machine:"Στοιχεία μηχανήματος",title:"Ονομασία",model:"Μοντέλο",maker:"Κατασκευαστής",code:"Κωδικός προσφοράς",inventory:"Αριθμός μητρώου",missing:"Δεν έχει οριστεί"},
  sr:{machine:"Podaci o mašini",title:"Naziv",model:"Model",maker:"Proizvođač",code:"Kod ponude",inventory:"Inventarski broj",missing:"Nije navedeno"}
 };
 return labels[language.slice(0,2)]??labels.bg;
}
