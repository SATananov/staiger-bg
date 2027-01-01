import Link from "next/link";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { EmptyState, publicCopy } from "@/components/shared/ui";
import { catalogVisualCopy } from "@/services/industrial-catalog";
import { showCatalogPagination } from "@/services/catalog-result-state";

export function CatalogUnavailable({ locale, standalone = false }: { locale: Locale; standalone?: boolean }) {
  const message = {
    bg: "Каталогът временно не е достъпен. Моля, опитайте отново по-късно.",
    en: "The catalogue is temporarily unavailable. Please try again later.",
    el: "Ο κατάλογος δεν είναι διαθέσιμος προσωρινά. Δοκιμάστε ξανά αργότερα.",
    sr: "Katalog trenutno nije dostupan. Pokušajte ponovo kasnije.",
  }[locale];
  const notice = <div className="container catalog-results-empty" role="status">
    {standalone ? <h1>{message}</h1> : <p>{message}</p>}
    <Link className="button button--secondary" href={hrefFor(locale, "/contacts")}>
      {getDictionary(locale).actions.contact}
    </Link>
  </div>;
  return standalone ? <main id="main-content" className="page">{notice}</main> : notice;
}

export function CatalogEmptyState({locale, filtered, resetHref}: {locale: Locale; filtered: boolean; resetHref: string}) {
  const t = getDictionary(locale);
  return <div className="catalog-results-empty">
    <EmptyState title={filtered ? publicCopy[locale].noOffers : t.labels.noInventory} description={publicCopy[locale].contactOffer}>
    <Link className="button button--secondary" href={filtered ? resetHref : hrefFor(locale, "/contacts")}>
      {filtered ? catalogVisualCopy[locale].reset : t.actions.contact}
    </Link>
    </EmptyState>
  </div>;
}

export function CatalogPagination({locale, page, pages, href}: {locale: Locale; page: number; pages: number; href: (page: number) => string}) {
  if (!showCatalogPagination(pages)) return null;
  const labels = {
    bg: ["Предишна страница", "Следваща страница"],
    en: ["Previous page", "Next page"],
    el: ["Προηγούμενη σελίδα", "Επόμενη σελίδα"],
    sr: ["Prethodna stranica", "Sledeća stranica"],
  }[locale];
  return <nav className="pagination" aria-label={getDictionary(locale).labels.pages}>
    {page > 1 ? <Link href={href(page - 1)} aria-label={labels[0]}>←</Link> : <span aria-disabled="true">←</span>}
    <p>{page} / {pages}</p>
    {page < pages ? <Link href={href(page + 1)} aria-label={labels[1]}>→</Link> : <span aria-disabled="true">→</span>}
  </nav>;
}
