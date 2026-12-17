import Link from "next/link";
import Image from "next/image";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {getAdminPreferences} from "@/lib/admin/preferences-server";
import {parseCompanyV33} from "@/lib/admin/company-v33-model";
import {companyFormValues,effectiveCompanyLogo} from "@/lib/admin/company-brand-defaults";
import {brand} from "@/config/brand";
import {contacts} from "@/services/company";
import {NormalizedImageForm} from "../../ui/normalized-image-form";
import {AccessBadge} from "../../ui/access-badge";
import {LiveActivity} from "./live-activity";
import {saveCompanyLogo} from "./logo-actions";
import {parseActivitySummary} from "@/lib/admin/activity-model";
import {AdminFrame,Feedback,adminStyles as styles} from "../../admin-ui";
import {PendingButton} from "../../staff/pending-button";
import {savePreferences,saveCompany} from "./actions";

const messages:Record<string,[boolean,string]>={saved:[true,"Настройките са запазени."],logo_saved:[true,"Фирменото лого е запазено."],logo_removed:[true,"Оригиналното фирмено лого е възстановено."],image_invalid:[false,"Изображението не може да бъде обработено. Изберете друга снимка."],conflict:[false,"Настройките са променени. Проверете актуалните данни и опитайте отново."],invalid:[false,"Проверете въведените данни."],error:[false,"Настройките не бяха запазени. Опитайте отново."]};
export const dynamic="force-dynamic";
export default async function SettingsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const staff=await requireStaffPage("presence:touch");
  const [params,preferences]=await Promise.all([searchParams,getAdminPreferences()]);
  const manage=hasPermission(staff.roles,"staff:manage");
  const tabs=[{key:"appearance",label:"Лични предпочитания"},{key:"security",label:"Сигурност"},...(manage?[{key:"company",label:"Фирмени данни"},{key:"activity",label:"Статистика"}]:[])];
  const tab=tabs.some(t=>t.key===params.tab)?String(params.tab):"appearance";
  const companyResult=tab==="company"&&manage?await staff.client.rpc("admin_v33_company_settings"):null;
  const savedCompany=companyResult&&!companyResult.error?parseCompanyV33(companyResult.data):null;
  // Do not use the configured deployment origin: that may be a preview host.
  const company=savedCompany?companyFormValues(savedCompany,{
    companyName:brand.companyName,email:contacts.officeEmail,
    phone:contacts.salesPhone+" / "+contacts.rentalsPhone,website:"https://steiger-bg.com"
  }):null;
  const activityResult=tab==="activity"&&manage?await staff.client.rpc("admin_v3_activity_summary"):null;
  const activity=activityResult&&!activityResult.error?parseActivitySummary(activityResult.data,process.env.STAIGER_VISITOR_ACTIVITY==="1"):null;
  const result=typeof params.result==="string"&&Object.hasOwn(messages,params.result)?messages[params.result]:null;
  return <AdminFrame signedIn staff={staff}>
    <h1>Настройки</h1><p className={styles.muted}>Персонализирайте работната си среда.</p>
    {result&&<Feedback ok={result[0]}>{result[1]}</Feedback>}
    <section className={`${styles.section} ${styles.settingsSection}`}>
      <nav className={styles.staffTabs} aria-label="Настройки">{tabs.map(t=><Link key={t.key} href={"/admin/workspace/settings?tab="+t.key} aria-current={tab===t.key?"page":undefined} className={tab===t.key?styles.staffTabActive:undefined}>{t.label}</Link>)}</nav>
      {tab==="appearance"&&<form action={savePreferences} className={styles.form}>
        <p className={styles.muted}>Предпочитанията се запазват в този браузър.</p><div className={styles.dossierGrid}>
          <div><h2>Външен вид</h2><label className={styles.field}>Разстояние между елементите<select name="density" defaultValue={preferences.density}><option value="comfortable">Стандартно</option><option value="compact">Компактно</option></select></label>
          <label className={styles.field}>Записи на страница (служители и история)<select name="pageSize" defaultValue={preferences.pageSize}>{[10,15,25,50].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
          <label className={styles.field}>Формат на датата<select name="dateFormat" defaultValue={preferences.dateFormat}><option value="medium">Стандартен</option><option value="short">Кратък</option></select></label></div>
          <div><h2>Известия</h2><label className={styles.field}>Брояч в горното меню<select name="reminders" defaultValue={String(preferences.reminders)}><option value="true">Показвай</option><option value="false">Скрий</option></select></label>
          <p className={styles.muted}>Известията остават достъпни и когато броячът е скрит.</p><Link href="/admin/notifications">Към известията</Link></div>
        </div><div className={styles.dossierSave}><PendingButton>Запази предпочитанията</PendingButton></div>
      </form>}
      {tab==="security"&&<><h2>Моят профил и сигурност</h2><p><AccessBadge state="yes">Двустепенна защита потвърдена за текущата сесия</AccessBadge></p><div className={styles.staffActionGrid}><Link className={styles.secondary} href="/admin/profile?tab=security">Сигурност на профила</Link><Link className={styles.secondary} href="/admin/password/forgot">Смяна на паролата</Link></div></>}
      {tab==="company"&&manage&&(company?<><form action={saveCompany} className={styles.form}><h2>Фирмени данни</h2><p className={styles.muted}>Вътрешни служебни контакти. Записването не променя публичния сайт.</p>{company.version===0&&<p className={styles.muted}>Познатите контакти са предложени от настоящия сайт. Проверете фирменото наименование, точния адрес и регистрационните данни преди запис.</p>}<input type="hidden" name="version" value={company.version}/>
        <div className={styles.dossierGrid}>
          <label className={styles.field}>Фирмено наименование<input name="companyName" defaultValue={company.companyName} required maxLength={160}/></label>
          <label className={styles.field}>ЕИК<input name="eik" defaultValue={company.eik} inputMode="numeric" pattern="[0-9]{9}|[0-9]{13}" maxLength={13}/></label>
          <label className={styles.field}>ДДС номер<input name="vatNumber" defaultValue={company.vatNumber} placeholder="BG…" maxLength={12}/></label>
          <label className={styles.field}>МОЛ / представляващ<input name="representative" defaultValue={company.representative} maxLength={160}/></label>
          <label className={styles.field}>Адрес<input name="address" defaultValue={company.address} maxLength={300}/></label>
          <label className={styles.field}>Имейл<input name="email" type="email" defaultValue={company.email} maxLength={254}/></label>
          <label className={styles.field}>Телефон(и)<input name="phone" type="tel" defaultValue={company.phone} maxLength={60}/></label>
          <label className={styles.field}>Уебсайт<input name="website" defaultValue={company.website} maxLength={250}/></label>
        </div><div className={styles.dossierSave}><PendingButton>Запази фирмените данни</PendingButton></div></form>
        <details className={styles.companyLogoDetails}><summary className={styles.companyLogoSummary}><span>Фирмено лого <span className={styles.muted}>· {company.logoBase64?"Персонализирано":"Оригинално"}</span></span><Image className={styles.companyLogoThumbnail} src={effectiveCompanyLogo(company)} width={140} height={50} alt="Текущо фирмено лого" unoptimized/></summary>
        <div className={styles.form}><p className={styles.muted}>Оригиналното лого се използва автоматично. Може да зададете друго лого за вътрешни документи. Публичният сайт остава непроменен.</p>
        <div className={styles.imagePickerPreview}><Image src={effectiveCompanyLogo(company)} width={240} height={96} alt="Текущо фирмено лого" unoptimized/></div>
        {company.version>0?<><NormalizedImageForm key={company.version+":"+String(params.result??"")} kind="logo" action={saveCompanyLogo}><input type="hidden" name="version" value={company.version}/><input type="hidden" name="operation" value="upload"/></NormalizedImageForm>
        {company.logoBase64&&<form action={saveCompanyLogo} className={styles.form}><input type="hidden" name="version" value={company.version}/><input type="hidden" name="operation" value="remove"/><div className={styles.dossierSave}><PendingButton secondary>Възстанови оригиналното лого</PendingButton></div></form>}</>:<p>Оригиналното лого е активно. За да качите друго лого, първо запазете фирмените данни.</p>}</div></details></>:<Feedback>Фирмените данни временно не са достъпни.</Feedback>)}
      {tab==="activity"&&manage&&<><h2>Текуща активност</h2><LiveActivity initial={activity} visitorsEnabled={process.env.STAIGER_VISITOR_ACTIVITY==="1"}/></>}
    </section>
  </AdminFrame>;
}
