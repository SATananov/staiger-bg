import {MachineCalendarBadge} from "@/components/catalog/machine-calendar-badge";
import {EquipmentSelectionActions} from "@/components/equipment/equipment-selection";
import {equipmentItem} from "@/services/equipment-selection";
import { CategoryVisual } from "@/components/catalog/category-visual";
import Link from "next/link";
import type { Locale } from "@/config/locales";
import type { EquipmentCategory, Machine, MachineSpecification } from "@/types/equipment";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { CategoryCard, MachineCard, categoryGallery, publicCopy, salesItemAction } from "@/components/shared/ui";
import { VisualMedia } from "@/components/shared/visuals";
import { PublicCatalogView } from "@/components/catalog/public-catalog-view";
import { publicCatalogViewCopy, publicTableSpecifications } from "@/services/public-catalog-view";
import { catalogImages } from "@/services/industrial-catalog";
import { bestPublicVisual } from "@/services/public-visuals";

function Specs({ specs, locale }: { specs: MachineSpecification[]; locale: Locale }) {
  const copy = publicCatalogViewCopy[locale];
  const available = publicTableSpecifications(specs);
  const entries = (items: MachineSpecification[]) => <dl className="public-table-specs">{items.map(spec => <div key={spec.key}><dt>{spec.label}</dt><dd>{spec.value}{spec.unit ? ` ${spec.unit}` : ""}</dd></div>)}</dl>;
  if (!available.length) return <span className="public-table-muted">{copy.missing}</span>;
  return <>{entries(available.slice(0, 3))}{available.length > 3 && <details className="public-table-more"><summary>{copy.more} ({available.length})</summary>{entries(available.slice(3))}</details>}</>;
}

export function CategoryCollection({ categories, locale, className = "", catalogOnly = false }: { categories: EquipmentCategory[]; locale: Locale; className?: string; catalogOnly?: boolean }) {
  if (!categories.length) return null;
  const copy = publicCatalogViewCopy[locale];
  const table = <div className="public-catalog-table-scroll" role="region" aria-label={copy.category} tabIndex={0}><table className="public-catalog-table public-catalog-table--categories"><caption className="public-catalog-sr-only">{getDictionary(locale).labels.categories}</caption><thead><tr><th scope="col">{copy.photo}</th><th scope="col">{copy.category}</th><th scope="col">{copy.details}</th></tr></thead><tbody>{categories.map(category => {
    const path = category.kind === "sales" ? `/sales/category/${category.slug}` : `/rentals/category/${category.slug}`;
    return <tr key={`${category.kind}-${category.id}`} data-cloud-cover={`${category.kind}:${category.id}`}><td className="public-table-photo"><Link prefetch={false} className="public-table-photo-link" href={hrefFor(locale,path)} aria-label={category.name}><div className="category-card__media"><CategoryVisual slug={category.slug} image={(catalogOnly?catalogImages(categoryGallery(category,locale)):categoryGallery(category,locale))[0]} catalogOnly={catalogOnly}/></div></Link></td><th scope="row"><Link prefetch={false} href={hrefFor(locale,path)}>{category.name}</Link></th><td><Link prefetch={false} className="text-link public-table-details" href={hrefFor(locale,path)}>{copy.open} <span aria-hidden="true">→</span></Link></td></tr>;
  })}</tbody></table></div>;
  return <PublicCatalogView locale={locale} table={table}><div className={`category-grid ${className}`}>{categories.map(category => <CategoryCard key={`${category.kind}-${category.id}`} category={category} locale={locale} catalogOnly={catalogOnly}/>)}</div></PublicCatalogView>;
}

export function MachineCollection({ machines, locale, className = "", catalogOnly = false }: { machines: Machine[]; locale: Locale; className?: string; catalogOnly?: boolean }) {
  if (!machines.length) return null;
  const copy = publicCatalogViewCopy[locale], t = getDictionary(locale);
  const table = <div className="public-catalog-table-scroll" role="region" aria-label={copy.machine} tabIndex={0}><table className="public-catalog-table public-catalog-table--machines"><caption className="public-catalog-sr-only">{copy.machine}</caption><thead><tr><th scope="col">{copy.photo}</th><th scope="col">{copy.machine}</th><th scope="col">{copy.kind}</th><th scope="col">{copy.specs}</th><th scope="col">{copy.details}</th></tr></thead><tbody>{machines.map(machine => {
    const path = machine.kind === "sales" ? `/sales/${machine.id}` : `/rentals/specifications/${machine.id}`;
    const primary = bestPublicVisual(catalogOnly?catalogImages(machine.images,machine.isDemonstration):machine.images);
    const images = primary ? [{ ...primary, demo: machine.isDemonstration }] : [];
    return <tr key={`${machine.kind}-${machine.id}`} data-cloud-cover={machine.id}><td className="public-table-photo"><VisualMedia images={images} locale={locale} watermark="auto" sizes="144px" className="machine-media"/></td><th scope="row"><Link prefetch={false} href={hrefFor(locale,path)}>{machine.title}</Link><MachineCalendarBadge locale={locale} event={machine.calendar}/></th><td className="public-table-kind">{machine.kind === "sales" ? t.nav.sales : t.nav.rentals}</td><td><Specs specs={machine.specifications} locale={locale}/></td><td><EquipmentSelectionActions item={equipmentItem(machine,images)} locale={locale}/><Link prefetch={false} className="text-link public-table-details" href={hrefFor(locale,path)}>{machine.kind === "sales" ? salesItemAction[locale] : publicCopy[locale].details} <span aria-hidden="true">→</span></Link></td></tr>;
  })}</tbody></table></div>;
  return <PublicCatalogView locale={locale} table={table}><div className={`category-grid ${className}`}>{machines.map(machine => <MachineCard key={`${machine.kind}-${machine.id}`} machine={machine} locale={locale} catalogOnly={catalogOnly}/>)}</div></PublicCatalogView>;
}

