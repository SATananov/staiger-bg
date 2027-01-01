import {PreviewLanguageForm} from "./preview-language-form";
import {quotePreviewLanguages,type QuotePreviewLanguage} from "@/lib/admin/quote-preview-language";
import {documentLocale} from "@/lib/admin/document-preview-language";
import ui from "./document-preview.module.css";
const copy={bg:["Език на PDF","Преглед на езика","Свободният текст остава оригинален, докато не бъде редактиран."],
 en:["PDF language","Preview language","Free text stays original until edited."],
 el:["Γλώσσα PDF","Προεπισκόπηση γλώσσας","Το ελεύθερο κείμενο παραμένει στο πρωτότυπο μέχρι την επεξεργασία."],
 sr:["Jezik PDF-a","Pregled jezika","Slobodan tekst ostaje originalan dok se ne uredi."]};
const names={"bg-BG":"Български","en-GB":"English","el-GR":"Ελληνικά","sr-Latn-RS":"Srpski"};
export function DocumentLanguageBar({language,action,ids=[]}:{language:QuotePreviewLanguage;action:string;ids?:readonly string[]}){
 const w=copy[documentLocale(language)];
 return <PreviewLanguageForm className={ui.controls} action={action}>
  {ids.map(id=><input key={id} type="hidden" name="doc" value={id}/>)}
  <label>{w[0]} <select name="lang" defaultValue={language}>{quotePreviewLanguages.map(l=><option key={l} value={l}>{names[l]}</option>)}</select></label>
  <button type="submit">{w[1]}</button><span>{w[2]}</span>
 </PreviewLanguageForm>;
}
