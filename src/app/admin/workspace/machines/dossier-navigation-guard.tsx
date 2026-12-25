"use client";
import {confirmAction} from "@/lib/admin/confirm-action";

import { useEffect, useRef, useState } from "react";
import styles from "@/app/admin/admin.module.css";

export function DossierNavigationGuard({ externalDirty = false, externalLocked = false, authoritative = false }: { externalDirty?: boolean; externalLocked?: boolean; authoritative?: boolean }) {
  const [dirtyCount, setDirtyCount] = useState(0);
  const externalDirtyRef = useRef(externalDirty);
  const externalLockedRef = useRef(externalLocked);
  useEffect(() => { externalDirtyRef.current = externalDirty; }, [externalDirty]);
  useEffect(() => { externalLockedRef.current = externalLocked; }, [externalLocked]);
  useEffect(() => {
    const dirtyForms = new Set<HTMLFormElement>();
    const markDirty = (event: Event) => {
      if (authoritative) return;
      const target = event.target;
      if (target instanceof Element) {
        const form = target.closest("form");
        if (form instanceof HTMLFormElement) { dirtyForms.add(form); setDirtyCount(dirtyForms.size); }
      }
    };
    const allowSubmit = (event: Event) => {
      if (authoritative) return;
      if (event.target instanceof HTMLFormElement) { dirtyForms.delete(event.target); setDirtyCount(dirtyForms.size); }
    };
    let bypass=false;
    const protectNavigation = async (event: MouseEvent) => {
      if(bypass)return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (anchor && externalLockedRef.current) { event.preventDefault(); event.stopPropagation(); return; }
      if (!anchor || ((authoritative || dirtyForms.size === 0) && !externalDirtyRef.current) || anchor.getAttribute("href")?.startsWith("#")) return;
      event.preventDefault();event.stopImmediatePropagation();
      if(await confirmAction("Имате незапазени промени. Да напуснете ли раздела без запис?")){
        dirtyForms.clear();setDirtyCount(0);bypass=true;
        try{(anchor as HTMLElement).click();}finally{bypass=false;}
      }
    };
    const protectUnload = (event: BeforeUnloadEvent) => {
      if ((authoritative || dirtyForms.size === 0) && !externalDirtyRef.current && !externalLockedRef.current) return;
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
  }, [authoritative]);
  return <p className={styles.dirtyIndicator} aria-live="polite">{(!authoritative && dirtyCount > 0) || externalDirty ? "Имате незапазени промени." : ""}</p>;
}
