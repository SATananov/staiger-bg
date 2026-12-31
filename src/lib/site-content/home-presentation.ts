export const HOME_ABOUT_FALLBACK="/images/about-editorial/about-diverse-hero.webp";
export function homeAboutPhotoSource(published:boolean,failed:boolean):string {
 return published&&!failed?"/api/public-about-photos?slot=office":HOME_ABOUT_FALLBACK;
}
export function homePhoneHref(phone:string):string {
 return "tel:"+phone.replace(/[^+\d]/g,"");
}
