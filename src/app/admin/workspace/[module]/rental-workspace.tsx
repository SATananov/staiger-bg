import Link from "next/link";
import { OfferMachineCell, OfferRowActions } from "../machines/offer-visual";
import { machineLabel } from "../machines/labels";
import styles from "./rental-workspace.module.css";

type Search = { q?: string; state?: string; status?: string; publication?: string; page?: string };
type Row = {
  id: string; machine_id: string; listing_code: string; review_status: string;
  publication_status: string; amount: number | null; currency: string | null;
  price_mode: string | null; price_unit: string | null; vat_included: boolean | null;
  machineTitle: string; machineModel: string; machineCode: string; title: string;
  status: string | null; preview?: { id: string; provisional: boolean };
};
const base = "/admin/workspace/rentals";
const statuses = ["available", "reserved", "rented", "unavailable", "unknown"];
const units: Record<string, string> = {
  hour: "час", hourly: "час", day: "ден", daily: "ден",
  week: "седмица", weekly: "седмица", month: "месец", monthly: "месец"
};
function href(search: Search, changes: Search = {}) {
  const values = { ...search, ...changes };
  const params = new URLSearchParams();
  for (const key of ["q", "state", "status", "publication", "page"] as const) {
    if (values[key]) params.set(key, values[key]!);
  }
  return base + (params.size ? "?" + params.toString() : "");
}
function price(row: Row) {
  if (row.amount == null) return row.price_mode === "on_request" ? "По запитване" : "Не е посочена";
  const amount = new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 2 }).format(Number(row.amount));
  const unit = row.price_unit ? units[row.price_unit.toLowerCase()] ?? row.price_unit : null;
  return amount + (row.currency?.trim() ? " " + row.currency.trim() : " · без валута") + (unit ? " / " + unit : " · без период");
}
function FilterSelect({ name, label, value, options }: {
  name: string; label: string; value?: string; options: [string, string][];
}) {
  return <label className={styles.field}>{label}
    <select name={name} defaultValue={value ?? ""}>{options.map(([key, text]) =>
      <option key={key} value={key}>{text}</option>)}</select>
  </label>;
}
export function RentalWorkspace({ rows, search, count, page, totalPages, unavailable, canManage }: {
  rows: Row[]; search: Search; count: number | null; page: number; totalPages: number;
  unavailable: boolean; canManage: boolean;
}) {
  return <div className={styles.workspace}>
    <header className={styles.heading}>
      <div><p className={styles.eyebrow}>Машини / Оферти за наем</p><h1>Под наем</h1>
        <p>Преглед на офертите, записаната наличност и ръчно въведените тарифи.</p></div>
      {canManage && <div className={styles.links}>
        <Link href="/admin/workspace/rental-requests">Запитвания за наем</Link>
        <Link href="/admin/workspace/availability">Наличност и календар</Link>
        <Link href="/admin/workspace/client-quotes">Клиентски оферти</Link>
      </div>}
    </header>
    <section className={styles.panel} aria-label="Филтри за оферти">
      <div className={styles.panelTitle}><h2>Филтри</h2><span>{count == null ? "—" : count} оферти</span></div>
      <form method="get" action={base} className={styles.filters}>
        <label className={styles.field}>Търсене
          <input name="q" defaultValue={search.q ?? ""} placeholder="Код, модел или заглавие" maxLength={100}/>
        </label>
        <FilterSelect name="status" label="Записана наличност" value={search.status}
          options={[["","Всички"], ...statuses.map(s=>[s,machineLabel(s)] as [string,string])]}/>
        <FilterSelect name="state" label="Преглед" value={search.state}
          options={[["","Всички"],["draft","Чернова"],["in_review","За преглед"],["approved","Одобрена"],["rejected","Отхвърлена"]]}/>
        <FilterSelect name="publication" label="Публикация" value={search.publication}
          options={[["","Всички"],["draft","Чернова"],["published","Публикувана"],["archived","Архивирана"]]}/>
        <div className={styles.filterActions}><button type="submit">Приложи</button>
          <Link href={base}>Изчисти</Link></div>
      </form>
      <nav className={styles.chips} aria-label="Бърз филтър по наличност">
        {["", ...statuses].map(s=><Link key={s} href={href(search,{status:s,page:""})}
          aria-current={(search.status ?? "")===s ? "true" : undefined}>
          {s ? machineLabel(s) : "Всички статуси"}</Link>)}
      </nav>
      <p className={styles.note}>Наличността е записана в офертата. Проверете конкретните дати в календара преди резервация.</p>
    </section>
    <section className={styles.panel} aria-label="Оферти за наем">
      <div className={styles.panelTitle}><h2>Оферти за наем</h2><span>Страница {page} от {totalPages}</span></div>
      {unavailable ? <p role="alert">Офертите временно не са достъпни.</p> :
      rows.length===0 ? <p>Няма оферти по избраните филтри.</p> :
      <div className={styles.list}>
        <div className={styles.listHead} aria-hidden="true"><span>Машина</span><span>Тарифа</span><span>Наличност</span><span>Преглед / публикация</span><span>Действия</span></div>
        {rows.map(r=><article key={r.id} className={styles.row}>
          <div className={styles.machine}>
            <OfferMachineCell machineId={r.machine_id} title={r.machineTitle} code={r.machineCode} model={r.machineModel} preview={r.preview}/>
            {(r.listing_code!==r.machineCode||r.title!==r.machineTitle)&&<small>Оферта {r.listing_code}{r.title!==r.machineTitle ? " · " + r.title : ""}</small>}
          </div>
          <div className={styles.cell} data-label="Тарифа"><strong>{price(r)}</strong>
            <small>{r.vat_included===null ? "ДДС не е посочен" : r.vat_included ? "ДДС включен" : "Без ДДС"}</small></div>
          <div className={styles.cell} data-label="Наличност"><span className={styles.badge} data-status={r.status ?? "unknown"}>{machineLabel(r.status ?? "unknown")}</span></div>
          <div className={styles.cell} data-label="Преглед / публикация"><strong>{machineLabel(r.review_status)}</strong><small>{machineLabel(r.publication_status)}</small></div>
          <div className={styles.cell} data-label="Действия"><OfferRowActions machineId={r.machine_id} listingId={r.id} kind="rental"
            canManage={canManage && r.publication_status==="published"} editLabel="Редактирай офертата" quoteLabel="Нова клиентска оферта"/></div>
        </article>)}
      </div>}
      <nav className={styles.pager} aria-label="Страници">
        {page>1&&<Link href={href(search,{page:String(page-1)})}>Предишна</Link>}
        <span>{page} / {totalPages}</span>
        {page<totalPages&&<Link href={href(search,{page:String(page+1)})}>Следваща</Link>}
      </nav>
    </section>
    {canManage&&<section className={styles.panel}><h2>Тарифи и договорени условия</h2>
      <p className={styles.note}>Тарифите се въвеждат ръчно при редакция на офертата. Специалните условия се договарят за конкретния клиент и се отразяват в клиентската оферта и договора.</p>
      <div className={styles.links}><Link href="/admin/workspace/machines?create=rental">Избери машина за оферта</Link></div>
    </section>}
  </div>;
}
