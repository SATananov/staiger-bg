import {AdminText} from "@/lib/admin/admin-locale-context";
import Link from "next/link";
import type { AdminDataState } from "@/lib/admin/data-state";
import styles from "../admin.module.css";

export function StatePanel({ state, title, children }: { state: AdminDataState<unknown>["kind"]; title?: string; children?: React.ReactNode }) {
  const defaultTitle: Record<AdminDataState<unknown>["kind"], string> = {
    ready: "Данните са налични", loading: "Зареждане", empty: "Няма записи", unavailable: "Данните не са достъпни",
    error: "Неуспешно зареждане", permission_denied: "Достъпът е отказан", not_implemented: "Модулът предстои",
  };
  const content: Record<AdminDataState<unknown>["kind"], string> = {
    ready: "Данните са налични.", loading: "Моля, изчакайте.", empty: "Няма записи за показване.",
    unavailable: "Данните временно не са достъпни.", error: "Опитайте отново.",
    permission_denied: "Профилът ви няма необходимите права.", not_implemented: "Функцията все още не е достъпна.",
  };
  return <section className={styles.statePanel} role={state === "error" || state === "permission_denied" ? "alert" : "status"} data-state={state}>
    <h2>{title ?? <AdminText text={defaultTitle[state]}/>}</h2><p>{children ?? <AdminText text={content[state]}/>}</p>
  </section>;
}

export function StatusBadge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "ready" | "planned" | "error" }) {
  const toneClass = tone === "ready" ? styles.statusReady : tone === "planned" ? styles.statusPlanned : tone === "error" ? styles.statusError : "";
  return <span className={`${styles.status} ${toneClass}`}>{children}</span>;
}

export type DataColumn<Row> = { key: string; label: string; render: (row: Row) => React.ReactNode };

export function DataTable<Row>({ rows, columns, getRowKey, caption, emptyMessage = "Няма записи." }: {
  rows: readonly Row[];
  columns: readonly DataColumn<Row>[];
  getRowKey: (row: Row) => string;
  caption: string;
  emptyMessage?: string;
}) {
  if (rows.length === 0) return <StatePanel state="empty">{emptyMessage}</StatePanel>;
  return <>
    <div tabIndex={0} role="region" aria-label="Таблица с хоризонтално превъртане" className={`${styles.tableWrap} ${styles.responsiveTableDesktop}`}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>{caption}</caption>
        <thead><tr>{columns.map((column) => <th scope="col" key={column.key}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={getRowKey(row)}>{columns.map((column) => <td key={column.key}>{column.render(row)}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <div className={styles.responsiveTableMobile} aria-label={caption}>
      {rows.map((row) => <dl className={styles.recordCard} key={getRowKey(row)}>{columns.map((column) => <div key={column.key}><dt>{column.label}</dt><dd>{column.render(row)}</dd></div>)}</dl>)}
    </div>
  </>;
}

export function SearchField({ id, label, name, placeholder }: { id: string; label: string; name: string; placeholder?: string }) {
  return <label className={styles.field} htmlFor={id}>{label}<input className={styles.control} id={id} name={name} type="search" placeholder={placeholder} /></label>;
}

export function FilterField({ id, label, name, options }: { id: string; label: string; name: string; options: readonly { value: string; label: string }[] }) {
  return <label className={styles.field} htmlFor={id}>{label}<select className={styles.control} id={id} name={name}>{options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>;
}

export function PaginationControls({ page, pageCount, hrefForPage, label = "Страници" }: { page: number; pageCount: number; hrefForPage: (page: number) => string; label?: string }) {
  const safePage = Math.max(1, Math.min(pageCount || 1, page));
  return <nav className={styles.pagination} aria-label={label}>
    {safePage > 1 ? <Link href={hrefForPage(safePage - 1)}>Предишна</Link> : <span aria-disabled="true">Предишна</span>}
    <span aria-current="page">Страница {safePage} от {Math.max(pageCount, 1)}</span>
    {safePage < pageCount ? <Link href={hrefForPage(safePage + 1)}>Следваща</Link> : <span aria-disabled="true">Следваща</span>}
  </nav>;
}

export function FormField({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return <div className={styles.field}><label htmlFor={htmlFor}>{label}</label>{children}{hint && <small className={styles.muted}>{hint}</small>}</div>;
}

export function ValidationMessage({ id, children }: { id: string; children: React.ReactNode }) {
  return <p id={id} className={styles.notice} role="alert">{children}</p>;
}

export function MediaPreviewPlaceholder({ title, kind, classification }: { title: string; kind: "image" | "document"; classification: "public" | "internal" | "owner-only" }) {
  const classificationLabel = { public: "Публичен след одобрение", internal: "Вътрешен", "owner-only": "Само за собственик" }[classification];
  return <figure className={styles.previewPlaceholder}>
    <div role="img" aria-label={`${kind === "image" ? "Преглед на изображение" : "Преглед на документ"} не е наличен`}>{kind === "image" ? "Прегледът на изображението предстои" : "Прегледът на документа предстои"}</div>
    <figcaption><strong>{title}</strong><span>{classificationLabel}</span><StatusBadge tone="planned">Няма свързан актив</StatusBadge></figcaption>
  </figure>;
}
