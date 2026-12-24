"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { defaultLocale, isLocale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { Container } from "@/components/shared/ui";

export default function NotFound() {
  const firstSegment = usePathname().split("/").filter(Boolean)[0] ?? defaultLocale;
  const locale = isLocale(firstSegment) ? firstSegment : defaultLocale;
  const t = getDictionary(locale);
  return <main id="main-content" className="page"><Container><section className="not-found"><p className="eyebrow">404</p><h1>{t.pages.notFoundTitle}</h1><p>{t.pages.notFoundBody}</p><Link className="button button--primary" href={hrefFor(locale, "")}>{t.nav.home}</Link></section></Container></main>;
}
