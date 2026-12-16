"use client";

import { useMemo, useState } from "react";
import styles from "../admin.module.css";
import { StatePanel } from "./components";

export type AdminTableRow = { id: string } & Record<string, string | number | null>;
export type AdminTableColumn = { key: string; label: string; searchable?: boolean; sortable?: boolean };
export type AdminTableFilter = { key: string; label: string; options: readonly { value: string; label: string }[] };

export function InteractiveDataTable({ rows, columns, filters = [], pageSize = 20, caption }: {
  rows: readonly AdminTableRow[];
  columns: readonly AdminTableColumn[];
  filters?: readonly AdminTableFilter[];
  pageSize?: number;
  caption: string;
}) {
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState("");
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("bg-BG");
    const result = rows.filter((row) => {
      const matchesSearch = !needle || columns.filter((column) => column.searchable !== false)
        .some((column) => String(row[column.key] ?? "").toLocaleLowerCase("bg-BG").includes(needle));
      const matchesFilters = filters.every((filter) => !filterValues[filter.key] || String(row[filter.key] ?? "") === filterValues[filter.key]);
      return matchesSearch && matchesFilters;
    });
    if (sortKey) result.sort((left, right) => {
      const a = left[sortKey]; const b = right[sortKey];
      const comparison = typeof a === "number" && typeof b === "number" ? a - b : String(a ?? "").localeCompare(String(b ?? ""), "bg-BG", { numeric: true, sensitivity: "base" });
      return descending ? -comparison : comparison;
    });
    return result;
  }, [columns, descending, filterValues, filters, query, rows, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / Math.max(1, pageSize)));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const sortBy = (key: string) => {
    if (sortKey === key) setDescending((value) => !value);
    else { setSortKey(key); setDescending(false); }
    setPage(1);
  };
  const renderCell = (row: AdminTableRow, key: string) => row[key] === null || row[key] === undefined || row[key] === "" ? "—" : String(row[key]);

  if (rows.length === 0) return <StatePanel state="empty">Източникът не съдържа записи.</StatePanel>;

  return <section aria-label={caption}>
    <div className={styles.tableToolbar}>
      <label className={styles.field}>Търсене<input className={styles.control} type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
      {filters.map((filter) => <label className={styles.field} key={filter.key}>{filter.label}<select className={styles.control} value={filterValues[filter.key] ?? ""} onChange={(event) => { setFilterValues((values) => ({ ...values, [filter.key]: event.target.value })); setPage(1); }}><option value="">Всички</option>{filter.options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>)}
    </div>
    {filtered.length === 0 ? <StatePanel state="empty">Няма записи, които съвпадат с търсенето и филтрите.</StatePanel> : <>
      <div tabIndex={0} role="region" aria-label="Таблица с хоризонтално превъртане" className={`${styles.tableWrap} ${styles.responsiveTableDesktop}`}>
        <table className={styles.table}><caption className={styles.srOnly}>{caption}</caption>
          <thead><tr>{columns.map((column) => <th scope="col" key={column.key} aria-sort={sortKey === column.key ? (descending ? "descending" : "ascending") : "none"}>{column.sortable === false ? column.label : <button className={styles.sortButton} type="button" onClick={() => sortBy(column.key)}>{column.label}<span aria-hidden="true">{sortKey === column.key ? (descending ? " ↓" : " ↑") : " ↕"}</span></button>}</th>)}</tr></thead>
          <tbody>{visible.map((row) => <tr key={row.id}>{columns.map((column) => <td key={column.key}>{renderCell(row, column.key)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className={styles.responsiveTableMobile}>{visible.map((row) => <dl className={styles.recordCard} key={row.id}>{columns.map((column) => <div key={column.key}><dt>{column.label}</dt><dd>{renderCell(row, column.key)}</dd></div>)}</dl>)}</div>
      <nav className={styles.pagination} aria-label="Страници на таблицата">
        <button className={styles.secondary} type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Предишна</button>
        <span aria-live="polite">Страница {currentPage} от {totalPages} · {filtered.length} записа</span>
        <button className={styles.secondary} type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Следваща</button>
      </nav>
    </>}
  </section>;
}
