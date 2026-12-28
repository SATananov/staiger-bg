import {requireCustomerAccess} from "@/app/admin/staff/customer-access-check";
import ui from "./customer-directory-links.module.css";
import {customerDisplayName,readCustomerNames} from "@/lib/admin/customer-names";
import {referenceCountryFor} from "@/lib/admin/customer-reference";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {translateAdmin,countryDisplayName} from "@/lib/admin/admin-translations";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminPreferences} from "@/lib/admin/preferences-server";
import { CUSTOMER_PATH,CUSTOMER_PERMISSION,type CustomerAssignee } from "@/lib/admin/customer-model";
import {CUSTOMER_COUNTRIES,CUSTOMER_RELATIONSHIPS,canonicalCountry,internationalQuery,internationalListHref,preferenceLabel,type InternationalSummary} from "@/lib/admin/customer-international";
import {AdminFrame,Feedback,adminStyles as styles} from "../../admin-ui";
import {DataTable,StatusBadge} from "../../ui/components";

export default async function CustomersPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const locale=await getAdminLocale();
  const t=(value:string)=>translateAdmin(locale,value);
  const staff=await requireStaffPage(CUSTOMER_PERMISSION);
  const access=await requireCustomerAccess(staff);
  const [params,preferences]=await Promise.all([searchParams,getAdminPreferences()]);
  const limit=preferences.pageSize,query=internationalQuery(params,limit);
  const [{data,error},assigneeResult]=await Promise.all([
    staff.client.rpc("admin_v40_customer_list_names",{p_query:query.q,p_kind:query.kind,p_status:query.status,p_country:query.country,p_assignee:query.assignee,p_relationship:query.relationship,p_offset:query.offset,p_limit:limit+1}),
    staff.client.rpc("admin_v40_customer_assignees")
  ]);
  const rows=(Array.isArray(data)?data:[]) as InternationalSummary[];
  const assignees=(Array.isArray(assigneeResult.data)?assigneeResult.data:[]) as CustomerAssignee[];
  return <AdminFrame signedIn staff={staff}>
    <div className={styles.staffHeading}><div><h1>{t("Клиенти")}</h1><p className={styles.muted}>{t("Клиентски досиета и служебни контакти.")}</p></div>{access.create&&<Link href={CUSTOMER_PATH+"/new"} className={styles.button}>{t("+ Нов клиент")}</Link>}</div>
    {params.result==="deleted"&&<Feedback ok>{t("Клиентското досие е изтрито окончателно.")}</Feedback>}
    <section className={`${styles.section} ${styles.customerDirectory}`}>
      <h2 className={styles.customerFilterHeading}>{t("Търсене")}</h2>
      <form method="get" className={styles.customerFilters}>
        <label className={styles.field}>{t("Търсене")}<input type="search" name="q" maxLength={100} defaultValue={query.q} placeholder={t("Име, ЕИК, номер, телефон или имейл")}/></label>
        <label className={styles.field}>{t("Държава")}<select name="country" defaultValue={query.country}><option value="all">{t("Всички държави")}</option>{CUSTOMER_COUNTRIES.map(c=><option key={c.code} value={c.code}>{countryDisplayName(locale,c.code,c.label)}</option>)}<option value="other">{t("Други държави")}</option></select></label>
        <label className={styles.field}>{t("Вид")}<select name="kind" defaultValue={query.kind}><option value="all">{t("Всички")}</option><option value="company">{t("Фирми")}</option><option value="person">{t("Физически лица")}</option></select></label>
        <label className={styles.field}>{t("Състояние")}<select name="status" defaultValue={query.status}><option value="active">{t("Активни")}</option><option value="archived">{t("Архивирани")}</option><option value="all">{t("Всички")}</option></select></label>
        <label className={styles.field}>{t("Взаимоотношения")}<select name="relationship" defaultValue={query.relationship}><option value="all">{t("Всички")}</option>{CUSTOMER_RELATIONSHIPS.filter(r=>r.value).map(r=><option key={r.value} value={r.value}>{t(r.label)}</option>)}</select></label>
        <label className={styles.field}>{t("Отговорен служител")}<select name="assignee" defaultValue={query.assignee}><option value="all">{t("Всички")}</option><option value="unassigned">{t("Не е възложен")}</option>{query.assignee!=="all"&&query.assignee!=="unassigned"&&!assignees.some(a=>a.user_id===query.assignee)&&<option value={query.assignee}>{t("Недостъпен служител")}</option>}{assignees.map(a=><option key={a.user_id} value={a.user_id}>{a.label}</option>)}</select></label>
        <div className={styles.customerFilterActions}><button className={styles.button} type="submit">{t("Търси")}</button><Link className={styles.secondary} href={CUSTOMER_PATH}>{t("Изчисти")}</Link></div>
      </form>
      {assigneeResult.error&&<Feedback>{t("Списъкът с отговорни служители временно не е достъпен.")}</Feedback>}
      {error||!Array.isArray(data)?<Feedback>{t("Клиентската база временно не е достъпна. Опитайте отново.")}</Feedback>:<DataTable rows={rows.slice(0,limit)} getRowKey={row=>row.id} caption={t("Клиентска база")} emptyMessage={t("Няма клиенти за избраните критерии.")} columns={[
        {key:"name",label:t("Клиент"),render:row=><><Link className={ui.customerLink} href={CUSTOMER_PATH+"/"+row.id}><strong>{customerDisplayName(row.name,readCustomerNames(row),locale)}</strong></Link>{customerDisplayName(row.name,readCustomerNames(row),locale)!==row.name&&<small>{row.name}</small>}<small>КЛ-{row.number.padStart(6,"0")}</small>{row.relationship&&<small>{t(preferenceLabel(CUSTOMER_RELATIONSHIPS,row.relationship))}</small>}</>},
        {key:"kind",label:t("Вид / рег. номер"),render:row=><>{row.kind==="company"?t("Фирма"):t("Физическо лице")}{row.registration&&<small>{row.registration}</small>}</>},
        {key:"contact",label:t("Контакти"),render:row=><>{row.phone||"—"}{row.email&&<small>{row.email}</small>}</>},
        {key:"location",label:t("Местоположение"),render:row=><>{row.city||"—"}<small>{countryDisplayName(locale,referenceCountryFor(row.country)?.code??"",canonicalCountry(row.country))}</small></>},
        {key:"assignee",label:t("Отговорник"),render:row=>row.assignee_label??t("Не е възложен")},
        {key:"status",label:t("Състояние"),render:row=><StatusBadge tone={row.archived?"neutral":"ready"}>{row.archived?t("Архивиран"):t("Активен")}</StatusBadge>},
        {key:"open",label:t("Действия"),render:row=><div className={styles.customerActions}>
          <Link className={styles.button} href={CUSTOMER_PATH+"/"+row.id}>{t("Отвори")}</Link>
          <details className={styles.customerActionMenu}>
            <summary aria-label={t("Допълнителни действия")+" · "+row.name}>⋯</summary>
            <div>
              {access.archive&&<Link href={CUSTOMER_PATH+"/"+row.id+"?manage="+(row.archived?"restore":"archive")+"#customer-management"}>{row.archived?t("Възстанови"):t("Архивирай")}</Link>}
              {staff.roles.includes("owner")&&<Link className={styles.customerDeleteLink} href={CUSTOMER_PATH+"/"+row.id+"?manage=delete#customer-management"}>{t("Изтрий")}</Link>}
            </div>
          </details>
        </div>}
      ]}/>}
      {!error&&Array.isArray(data)&&<nav className={styles.pagination} aria-label={t("Страници")}>{query.page>1?<Link href={internationalListHref(query,query.page-1)}>{t("← Предишна")}</Link>:<span/>}<span>{t("Страница")} {query.page}</span>{rows.length>limit&&query.page<query.maxPage?<Link href={internationalListHref(query,query.page+1)}>{t("Следваща →")}</Link>:<span/>}</nav>}
    </section>
  </AdminFrame>;
}
