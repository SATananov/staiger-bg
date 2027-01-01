import {serviceDocumentLabel} from "./service-document-labels.ts";
import {documentLocale} from "./document-preview-language.ts";
import type {QuotePreviewLanguage} from "./quote-preview-language.ts";
// Local, reviewed presets only. Unknown text is left intact for manual review.
const presets:readonly (readonly string[])[]=[
 ["Без видими повреди","No visible damage","Χωρίς ορατές ζημιές","Bez vidljivih oštećenja"],
 ["Следи от употреба","Signs of use","Ίχνη χρήσης","Tragovi upotrebe"],
 ["Установени повреди","Damage observed","Διαπιστώθηκαν ζημιές","Utvrđena oštećenja"],
 ["Необходима е допълнителна проверка","Further inspection required","Απαιτείται πρόσθετος έλεγχος","Potrebna dodatna provera"],
 ["Пълно","Full","Πλήρες","Puno"],["Празно","Empty","Άδειο","Prazno"],["Резерва","Reserve","Ρεζέρβα","Rezerva"]
];
export function prepareKnownText(value:string,language:QuotePreviewLanguage):string {
 const index={bg:0,en:1,el:2,sr:3}[documentLocale(language)];
 return presets.find(row=>row.includes(value))?.[index]??serviceDocumentLabel(value,language);
}
