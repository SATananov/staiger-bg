import {requireCustomerAccess} from "@/app/admin/staff/customer-access-check";
import {customerDisplayName,readCustomerNames} from "@/lib/admin/customer-names";
import {countryDisplayName} from "@/lib/admin/admin-translations";
import {referenceCountryFor} from "@/lib/admin/customer-reference";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {translateAdmin} from "@/lib/admin/admin-translations";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminPreferences} from "@/lib/admin/preferences-server";
import {formatAdminDate} from "@/lib/admin/preferences-model";
import {CUSTOMER_PATH,CUSTOMER_PERMISSION,CUSTOMER_UUID,customerQuery,type CustomerAssignee,type CustomerEvent} from "@/lib/admin/customer-model";
import {internationalDetail,canonicalCountry,countryTaxLabels,preferenceLabel,CUSTOMER_LANGUAGES,CUSTOMER_CURRENCIES,CUSTOMER_RELATIONSHIPS,CUSTOMER_CHANNELS,CUSTOMER_INTERESTS} from "@/lib/admin/customer-international";
import {AdminFrame,Feedback,adminStyles as styles} from "../../../admin-ui";
import {StatusBadge,DataTable} from "../../../ui/components";
import {ConfirmForm} from "../../../staff/confirm-form";
import {PendingButton} from "../../../staff/pending-button";
import {archiveCustomer,deleteCustomer} from "../actions";
import {CustomerForm} from "../customer-form";
import dossier from "../customer-dossier.module.css";
import {CustomerQuoteLinks} from "../customer-quote-links";

const feedback:Record<string,[boolean,string]>={
  created:[true,"Клиентът е създаден успешно."],saved:[true,"Клиентските данни са запазени."],
  archived:[true,"Клиентът е преместен в архива."],restored:[true,"Клиентът е възстановен."],
  conflict:[false,"Друг служител е променил досието. Проверете актуалните данни."],
  delete_error:[false,"Изтриването е отказано. Проверете правата, версията и зависимостите."],
  invalid:[false,"Действието не е валидно."],error:[false,"Действието не беше извършено. Опитайте отново."]
};
export default async function CustomerDetailPage({params,searchParams}:{params:Promise<{customerId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const locale=await getAdminLocale();
  const t=(value:string)=>translateAdmin(locale,value);
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const access=await requireCustomerAccess(staff);
  const [{customerId},query,preferences]=await Promise.all([params,searchParams,getAdminPreferences()]);
  const base=CUSTOMER_PATH+"/"+customerId;
  const result=CUSTOMER_UUID.test(customerId)?await staff.client.rpc("admin_v40_customer_detail",{p_id:customerId}):null;
  const row=result&&!result.error?internationalDetail(result.data):null;
  if(!row||row.id!==customerId)return <AdminFrame signedIn staff={staff}><h1>{t("Клиентско досие")}</h1><Feedback>{t("Досието не е достъпно.")}</Feedback><Link href={CUSTOMER_PATH}>{t("Към клиенти")}</Link></AdminFrame>;
  const history=query.tab==="history",quotes=query.tab==="quotes";
  const paging=customerQuery(query,preferences.pageSize);
  const assignees=!history&&!quotes&&!row.archived?await staff.client.rpc("admin_v40_customer_assignees"):null;
  const events=history?await staff.client.rpc("admin_v40_customer_history",{p_id:row.id,p_offset:paging.offset,p_limit:preferences.pageSize+1}):null;
  const items=(Array.isArray(events?.data)?events.data:[]) as CustomerEvent[];
  const resultMessage=typeof query.result==="string"&&Object.hasOwn(feedback,query.result)?feedback[query.result]:null;
  return <AdminFrame signedIn staff={staff}>
    <div className={styles.staffHeading}><h1>{t("Клиентско досие")}</h1><Link className={styles.secondary} href={CUSTOMER_PATH}>{t("← Към клиенти")}</Link></div>
    {resultMessage&&<Feedback ok={resultMessage[0]}>{t(resultMessage[1])}</Feedback>}

    <section className={styles.section+" "+dossier.surface}>
      <div className={styles.staffHeading+" "+dossier.header}><div><h2>{customerDisplayName(row.name,readCustomerNames(result?.data),locale)}</h2>{customerDisplayName(row.name,readCustomerNames(result?.data),locale)!==row.name&&<p className={styles.muted}>{row.name}</p>}<p className={styles.muted}>КЛ-{row.number.padStart(6,"0")} · {row.kind==="company"?t("Фирма"):t("Физическо лице")} · {countryDisplayName(locale,referenceCountryFor(row.country)?.code??"",canonicalCountry(row.country))}</p></div><StatusBadge tone={row.archived?"neutral":"ready"}>{row.archived?t("Архивиран"):t("Активен")}</StatusBadge></div>
      <nav className={styles.staffTabs} aria-label={t("Раздели на клиентското досие")}><Link href={base} aria-current={!history&&!quotes?"page":undefined} className={!history&&!quotes?styles.staffTabActive:undefined}>{t("Данни и контакти")}</Link><Link href={base+"?tab=history"} aria-current={history?"page":undefined} className={history?styles.staffTabActive:undefined}>{t("История")}</Link><Link href={base+"?tab=quotes"} aria-current={quotes?"page":undefined} className={quotes?styles.staffTabActive:undefined}>{t("Оферти и договори")}</Link></nav>
      {quotes?<CustomerQuoteLinks customerId={row.id} archived={row.archived} locale={locale} client={staff.client}/>:history?<>{events?.error||!Array.isArray(events?.data)?<Feedback>{t("Историята временно не е достъпна.")}</Feedback>:<DataTable rows={items.slice(0,preferences.pageSize)} getRowKey={item=>item.event_id} caption={t("История на клиента")} emptyMessage={t("Няма действия на тази страница.")} columns={[
        {key:"date",label:t("Дата и час"),render:item=>formatAdminDate(item.occurred_at,preferences,locale)},
        {key:"actor",label:t("Извършил"),render:item=>item.actor_label},
        {key:"action",label:t("Действие"),render:item=>item.action_label}
      ]}/>}
      {!events?.error&&Array.isArray(events?.data)&&<nav className={styles.pagination}>{paging.page>1?<Link href={base+"?tab=history&page="+(paging.page-1)}>{t("← Предишна")}</Link>:<span/>}<span>{t("Страница")} {paging.page}</span>{items.length>preferences.pageSize&&paging.page<paging.maxPage?<Link href={base+"?tab=history&page="+(paging.page+1)}>{t("Следваща →")}</Link>:<span/>}</nav>}</>:<>
        {row.archived?<><p>{t("Клиентът е архивиран. Възстановете го, ако е необходима редакция.")}</p>
          <dl className={styles.dossierFacts}>{[[countryTaxLabels(row.country).registration,row.registration],[countryTaxLabels(row.country).vat,row.vat],[t("Представляващ"),row.representative],[t("Област / регион"),row.region],[t("Населено място"),row.city],[t("Пощенски код"),row.postal_code],[t("Адрес"),row.address],[t("Имейл"),row.email],[t("Телефон"),row.phone],[t("Отговорен служител на Щайгер БГ"),row.assignee_label],[t("Взаимоотношения"),preferenceLabel(CUSTOMER_RELATIONSHIPS,row.relationship)],[t("Език"),preferenceLabel(CUSTOMER_LANGUAGES,row.preferred_language)],[t("Валута"),preferenceLabel(CUSTOMER_CURRENCIES,row.preferred_currency)],[t("Предпочитан контакт"),preferenceLabel(CUSTOMER_CHANNELS,row.contact_channel)],["Интерес",row.interests.map(i=>preferenceLabel(CUSTOMER_INTERESTS,i)).join(", ")],[t("Бележки"),row.notes]].map(([label,value])=><div key={label ?? ""} className={styles.customerFact}><dt>{t(label ?? "")}</dt><dd>{value||"—"}</dd></div>)}</dl>
          <details className={styles.customerAccordion}><summary>Допълнителни лица за контакт при клиента · {row.contacts.length}</summary>{row.contacts.map((c,i)=><p key={i}>{c.name} · {c.position||"—"} · {c.email||"—"} · {c.phone||"—"}</p>)}</details></>
          :assignees?.error||!Array.isArray(assignees?.data)?<Feedback>{t("Редакцията временно не е достъпна.")}</Feedback>:<fieldset disabled={!access.edit}><CustomerForm key={row.version} customer={row} assignees={assignees.data as CustomerAssignee[]}/></fieldset>}
        <details id="customer-management" className={styles.customerAccordion} open={query.manage==="archive"||query.manage==="delete"||query.manage==="restore"}><summary>{t("Управление на записа")}</summary><div className={styles.customerContactBody}><p className={styles.muted}>{row.archived?t("Възстановяването връща клиента в активния списък."):t("Архивирането запазва данните и историята, но скрива клиента от активния списък.")}</p>
          {access.archive&&<ConfirmForm action={archiveCustomer} message={row.archived?t("Да възстановим ли клиента?"):t("Да архивираме ли клиента?")}><input type="hidden" name="id" value={row.id}/><input type="hidden" name="version" value={row.version}/><input type="hidden" name="archived" value={String(!row.archived)}/><PendingButton secondary>{row.archived?t("Възстанови клиента"):t("Архивирай клиента")}</PendingButton></ConfirmForm>}
          {access.remove&&staff.roles.includes("owner")&&<details className={styles.customerAccordion} open={query.manage==="delete"}><summary>{t("Окончателно изтриване")}</summary>
            <p>{t("Необратимо действие. Използвайте само когато няма зависими данни или задължение за съхранение. Одитното събитие остава.")}</p>
            <ConfirmForm action={deleteCustomer} message={t("Да изтрием ли окончателно това досие?")}>
              <input type="hidden" name="id" value={row.id}/><input type="hidden" name="version" value={row.version}/>
              <label className={styles.field}>{t("Въведете номера на клиента без КЛ- и водещите нули")}<input name="number" required inputMode="numeric" pattern="[0-9]+"/></label>
              <PendingButton secondary>{t("Изтрий окончателно")}</PendingButton>
            </ConfirmForm>
          </details>}
        </div></details>
      </>}
    </section>
  </AdminFrame>;
}
