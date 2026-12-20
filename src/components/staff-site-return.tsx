"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/config/locales";
import styles from "./staff-site-return.module.css";

const labels = {
  bg: ["Служебен достъп", "Към администрацията"],
  en: ["Staff session", "Return to administration"],
  el: ["Πρόσβαση προσωπικού", "Επιστροφή στη διαχείριση"],
  sr: ["Pristup za zaposlene", "Povratak u administraciju"],
};

export function StaffSiteReturn({ locale }: { locale: Locale }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/staff-session", { cache: "no-store", signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        if (mounted) setActive(data?.active === true);
      } catch {
        if (mounted) setActive(false);
      }
    }
    void check();
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted = false;
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  if (!active) return null;
  const [label, link] = labels[locale];
  return <div className={styles.bar}>
    <span>{label}</span>
    <a href={`/admin?lang=${locale}`}>{link} →</a>
  </div>;
}
