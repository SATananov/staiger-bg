export type CatalogKind = "sales" | "rentals";
export type MachineImageVariant = "legacy" | "main" | "original" | "thumbnail" | "branded" | "studio";
export interface EquipmentCategory { id: string; slug: string; name: string; kind: CatalogKind; sourceUrl?: string; description?: string | null; gallery?: MachineImage[]; galleryNote?: string }
export interface MachineSpecification { key: string; label: string; value: string | number | null; unit?: string | null }
export interface MachineImage { src: string; thumbnailSrc?: string; alt: string; width?: number; height?: number; demo?: boolean; variant?: MachineImageVariant }
export interface MachineDocument { title: string; href: string; type?: string | null }
export interface Machine {
  calendar?: import("../services/machine-calendar").PublicCalendarStatus;
  id: string; slug: string; title: string; categoryId: string; kind: CatalogKind;
  manufacturer?: string | null; model?: string | null; year?: number | null;
  price?: number | null; currency?: string | null; mileage?: number | null;
  operatingHours?: number | null; condition?: string | null; description?: string | null;
  equipment?: string[]; specifications: MachineSpecification[]; images: MachineImage[];
  documents: MachineDocument[]; sourceUrl?: string | null; isDemonstration?: boolean;
}
export interface ContactInformation { salesPhone: string; rentalsPhone: string; servicePhone: string; mobileServicePhone: string; officeEmail: string; serviceEmail: string; locations: { name: string; address?: string }[] }
export interface Project { id: string; title: string; description?: string | null; images: MachineImage[] }
export interface Service { id: string; title: string; description: string; href: string }

