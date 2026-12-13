"use client";

import { useEffect, useState } from "react";
import styles from "@/app/admin/admin.module.css";

export function DossierNavigationGuard() {
  const [dirtyCount, setDirtyCount] = useState(0);
  useEffect(() => {
    const dirtyForms = new Set<HTMLFormElement>();
    const markDirty = (event: Event) => {
      const target = event.target;
      if (target instanceof Element) {
        const form = target.closest("form");
        if (form instanceof HTMLFormElement) { dirtyForms.add(form); setDirtyCount(dirtyForms.size); }
      }
    };
    const allowSubmit = (event: Event) => {
      if (event.target instanceof HTMLFormElement) { dirtyForms.delete(event.target); setDirtyCount(dirtyForms.size); }
    };
    const protectNavigation = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!anchor || dirtyForms.size === 0 || anchor.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm("Имате незапазени промени. Да напуснете ли раздела без запис?")) {
        event.preventDefault();
        event.stopPropagation();
      } else { dirtyForms.clear(); setDirtyCount(0); }
    };
    const protectUnload = (event: BeforeUnloadEvent) => {
      if (dirtyForms.size === 0) return;
      event.preventDefault();
      event.returnValue = "";
    };
    document.addEventListener("input", markDirty, true);
    document.addEventListener("change", markDirty, true);
    document.addEventListener("submit", allowSubmit, true);
    document.addEventListener("click", protectNavigation, true);
    window.addEventListener("beforeunload", protectUnload);
    return () => {
      document.removeEventListener("input", markDirty, true);
      document.removeEventListener("change", markDirty, true);
      document.removeEventListener("submit", allowSubmit, true);
      document.removeEventListener("click", protectNavigation, true);
      window.removeEventListener("beforeunload", protectUnload);
    };
  }, []);
  return <p className={styles.dirtyIndicator} aria-live="polite">{dirtyCount ? "Имате незапазени промени." : ""}</p>;
}
