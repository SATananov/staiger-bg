"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";

/* eslint @next/next/no-img-element: off -- Picker previews use the authenticated same-origin thumbnail endpoint. */

import { useEffect, useMemo, useRef, useState } from "react";
import styles from "@/app/admin/admin.module.css";

type ImageItem = { asset_id: string; original_filename: string; label: string; provisional: boolean; review_status: string; processing_status: string; width_px: number | null; height_px: number | null };
type AttachAction = (formData: FormData) => Promise<void>;

export function ReusableImagePicker({ machineId, rowVersion, images, attachAction }: { machineId: string; rowVersion: number; images: ImageItem[]; attachAction: AttachAction }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (open && node && !node.open) openFloatingDialog(node);
    if (!open && node?.open) node.close();
  }, [open]);
  const filtered = useMemo(() => images.filter((image) => {
    const matchesQuery = image.original_filename.toLocaleLowerCase("bg-BG").includes(query.trim().toLocaleLowerCase("bg-BG"));
    const matchesStatus = status === "all" || (status === "ready" ? image.processing_status === "ready" : image.review_status === status);
    return matchesQuery && matchesStatus;
  }), [images, query, status]);
  const pageSize = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const statusLabel = (value: string) => ({ ready: "Готово за преглед", review: "Чака преглед", approved: "Одобрено", draft: "Чернова", in_review: "За преглед", rejected: "Отхвърлено" } as Record<string, string>)[value] ?? value;
  return <>
    <button data-admin-window-trigger={`machine-image-picker:${machineId}`} className={styles.button} type="button" onClick={() => setOpen(true)}>Избери съществуващо изображение ({images.length})</button>
    <dialog data-admin-window-id={`machine-image-picker:${machineId}`} data-admin-window-scroll="true" ref={dialog} className={styles.mediaPickerDialog} aria-labelledby="media-picker-title" onCancel={(event) => { event.preventDefault(); setOpen(false); }} onClose={() => setOpen(false)}>
   <div className="admin-window-content admin-window-form-content">
      <header className={styles.mediaPickerHeader}><h2 id="media-picker-title">Медийна библиотека · изображения</h2><button className={styles.secondary} type="button" onClick={() => setOpen(false)} aria-label="Затвори библиотеката">Затвори</button></header>
      <div className={styles.mediaPickerToolbar}>
        <label className={styles.field}>Търсене по име<input className={styles.control} type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Име на източника"/></label>
        <label className={styles.field}>Статус<select className={styles.control} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="all">Всички</option><option value="ready">Готово за преглед</option><option value="review">Чака преглед</option><option value="approved">Одобрено</option><option value="draft">Чернова</option></select></label>
      </div>
      <p className={styles.mediaPickerHint}>Показани са само готови частни миниатюри, достъпни за тази роля. Снимките, които вече са свързани с досието, са изключени.</p>
      <div className={styles.mediaPickerGrid}>
        {visible.length ? visible.map((image) => <article className={styles.mediaPickerItem} key={image.asset_id}>
          <div className={styles.mediaPickerThumbWrap}><img className={styles.mediaPickerThumb} src={`/api/admin/media/${image.asset_id}/preview?machineId=${machineId}&variant=thumbnail&scope=reusable`} alt={image.label} loading="lazy" onError={(event) => { event.currentTarget.hidden = true; const fallback = event.currentTarget.nextElementSibling; if (fallback instanceof HTMLElement) fallback.hidden = false; }}/><span className={styles.mediaPickerThumbFallback} hidden>Визуализацията временно не е достъпна</span><span className={styles.provisionalImageBadge}>Административен преглед</span></div>
          <div className={styles.mediaPickerItemInfo}><strong title={image.original_filename}>{image.label}</strong><small>{statusLabel(image.processing_status)} · {statusLabel(image.review_status)}{image.width_px && image.height_px ? ` · ${image.width_px} × ${image.height_px} px` : ""}</small><details><summary>Име на източника</summary><span>{image.original_filename}</span></details></div>
          <form action={attachAction}><input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="mediaId" value={image.asset_id}/><button className={styles.secondary}>Свържи</button></form>
        </article>) : <p className={styles.mediaPickerEmpty}>Няма изображения за тези критерии.</p>}
      </div>
      <footer className={styles.mediaPickerFooter}><span>{filtered.length} изображения · страница {currentPage} от {pages}</span><div><button className={styles.secondary} type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Предишна</button><button className={styles.secondary} type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Следваща</button></div></footer>
      </div>
  </dialog>
  </>;
}
