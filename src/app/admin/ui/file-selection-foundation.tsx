"use client";

import { useId, useState } from "react";
import styles from "../admin.module.css";

const APPROVED_PREVIEW_FORMATS = ".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.webp";

export function FileSelectionFoundation() {
  const id = useId();
  const [selected, setSelected] = useState<{ name: string; size: number; type: string } | null>(null);
  return <section className={styles.section} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>Избор на файл · основа</h2>
    <label className={styles.field} htmlFor={`${id}-file`}>Изберете локален документ или изображение
      <input id={`${id}-file`} className={styles.control} type="file" accept={APPROVED_PREVIEW_FORMATS} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        setSelected(file ? { name: file.name, size: file.size, type: file.type || "неопределен тип" } : null);
      }} />
    </label>
    <p className={styles.muted}>Изборът остава в браузъра: файлът не се чете, качва или изпраща. Пълната проверка, обработка и качване предстоят във PHASE 08.</p>
    {selected && <p className={styles.statePanel} role="status">Избран локален файл: <strong>{selected.name}</strong> · {new Intl.NumberFormat("bg-BG").format(selected.size)} байта · {selected.type}</p>}
  </section>;
}
