"use client";

import { useState } from "react";
import Image from "next/image";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { homeEditorialCover, homeTaskSlugs, type HomeTask } from "@/services/industrial-home";
import styles from "./industrial-home.module.css";

const copy = {
  bg: { title: "Намерете своята машина", mode: "Търся техника за", query: "Марка, модел или наименование", purpose: "Каква работа предстои?", all: "Всички видове техника", tasks: ["Достъп на височина", "Вертикално повдигане", "Тежки товари", "Работа с автовишка"] },
  en: { title: "Find your machine", mode: "I need equipment for", query: "Brand, model or name", purpose: "What is the job?", all: "All equipment types", tasks: ["Access at height", "Vertical lifting", "Heavy loads", "Truck-mounted access"] },
  el: { title: "Βρείτε το μηχάνημά σας", mode: "Χρειάζομαι εξοπλισμό για", query: "Μάρκα, μοντέλο ή ονομασία", purpose: "Ποια εργασία σχεδιάζετε;", all: "Όλοι οι τύποι εξοπλισμού", tasks: ["Πρόσβαση σε ύψος", "Κατακόρυφη ανύψωση", "Βαριά φορτία", "Πρόσβαση με καλαθοφόρο"] },
  sr: { title: "Pronađite svoju mašinu", mode: "Tražim opremu za", query: "Marka, model ili naziv", purpose: "Koji posao planirate?", all: "Sve vrste opreme", tasks: ["Pristup na visini", "Vertikalno podizanje", "Teški tereti", "Rad kamionskom platformom"] },
} satisfies Record<Locale, { title: string; mode: string; query: string; purpose: string; all: string; tasks: string[] }>;

export function HomeFinder({ locale }: { locale: Locale }) {
  const [kind, setKind] = useState<"sales" | "rentals">("rentals");
  const [task, setTask] = useState<HomeTask | "">("");
  const t = getDictionary(locale), c = copy[locale];
  return <section className={styles.finder} aria-label={c.title}>
    <div className={`container ${styles.finderInner}`}>
      <h2>{c.title}</h2>
      <form className={styles.finderForm} method="get" action={hrefFor(locale, kind === "sales" ? "/sales" : "/rentals")}>
        <fieldset className={styles.taskField}>
          <legend>{c.purpose}</legend>
          <div className={styles.taskGrid}>
            {homeTaskSlugs.map((slug, index) => <label className={styles.taskOption} key={slug}>
              <input type="radio" name="category" value={slug} checked={task === slug} onChange={() => setTask(slug)}/>
              <span className={styles.taskArt}><Image src={homeEditorialCover(slug)!} alt="" width={100} height={72} unoptimized/></span>
              <span className={styles.taskTitle}>{c.tasks[index]}</span>
              <span className={styles.taskCheck} aria-hidden="true">{task === slug ? "✓" : "↗"}</span>
            </label>)}
          </div>
          <label className={styles.taskReset}><input type="radio" name="category" value="" checked={task === ""} onChange={() => setTask("")}/>{c.all}</label>
        </fieldset>
        <label><span>{c.mode}</span>
          <select value={kind} onChange={event => setKind(event.target.value === "rentals" ? "rentals" : "sales")}>
            <option value="rentals">{t.nav.rentals}</option>
            <option value="sales">{t.nav.sales}</option>
          </select>
        </label>
        <label><span>{c.query}</span><input type="search" name="q" maxLength={120} placeholder={c.query}/></label>
        <button className="button button--primary" type="submit">{t.actions.search} <span aria-hidden="true">→</span></button>
      </form>
    </div>
  </section>;
}
