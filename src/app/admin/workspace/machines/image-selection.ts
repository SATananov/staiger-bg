export const MACHINE_PHOTO_ROLES = new Set([
  "machine_photo",
  "machine_photograph",
  "full_machine_photo",
  "equipment_photo",
]);

const EXCLUDED_MEDIA_ROLES = /(?:technical[_ -]?(?:drawing|datasheet|document|documentation)|drawing|diagram|schematic|manual|catalog(?:ue)?|certificate|inspection[_ -]?document|identification[_ -]?plate|data[_ -]?plate|serial[_ -]?plate|nameplate|vin[_ -]?plate|license[_ -]?plate|plate|document|diagnostic(?:[_ -]?evidence)?|service[_ -]?evidence)/;
const EXCLUDED_FILE_NAMES = /(?:technical[_ -]?(?:drawing|datasheet|document)|drawing|diagram|schematic|manual|catalog(?:ue)?|certificate|inspection|identification[_ -]?plate|data[_ -]?plate|serial[_ -]?plate|nameplate|vin[_ -]?plate|license[_ -]?plate|diagnostic|plate|\.pdf$)/i;

export function normalizedMediaRole(provenance: unknown): string {
  if (!provenance || typeof provenance !== "object") return "";
  const values = provenance as Record<string, unknown>;
  const role = String(values.source_media_classification ?? values.content_role ?? values.media_classification ?? "")
    .toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  const sourceUrl = String(values.source_url ?? "");
  // These two unclassified SMK 80 legacy assets were visually confirmed as a
  // dimensioned machine drawing and a load chart in the authenticated gallery.
  const confirmedLegacyDiagram = /\/upload\/images\/products\/(?:80-151|80-17)\.jpg(?:[?#].*)?$/i.test(sourceUrl);
  if (confirmedLegacyDiagram || /(?:technical[_ -]?(?:drawing|datasheet|document)|drawing|diagram|schematic|manual|catalog(?:ue)?|certificate|inspection|identification[_ -]?plate|data[_ -]?plate|serial[_ -]?plate|nameplate|vin[_ -]?plate|license[_ -]?plate|diagnostic|service[_ -]?evidence|plate|\.pdf$)/i.test(sourceUrl)) {
    return "technical_document";
  }
  return role;
}

export function isMachineBrandingCandidate(input: MachineImageCandidate): boolean {
  return isSafeMachinePhotoCandidate(input) && ["image/jpeg", "image/png", "image/webp"].includes(input.mimeType?.toLowerCase() ?? "");
}

export function isSafeMachinePhotoCandidate(input: {
  role: string;
  filename: string | null;
  mimeType: string | null;
  ingestStatus: string | null;
  processingStatus: string | null;
}): boolean {
  if (!input.mimeType?.toLowerCase().startsWith("image/")) return false;
  if (input.ingestStatus !== "ready" || !["ready", "review"].includes(input.processingStatus ?? "")) return false;
  const role = input.role.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  if (EXCLUDED_MEDIA_ROLES.test(role) || EXCLUDED_FILE_NAMES.test(input.filename ?? "")) return false;
  return true;
}

export type MachineImageCandidate = {
  id: string;
  isMain: boolean;
  reviewStatus: string;
  role: string;
  filename: string | null;
  mimeType: string | null;
  ingestStatus: string | null;
  processingStatus: string | null;
};

export function chooseMachineAdminPreview<T extends MachineImageCandidate>(images: readonly T[]): { image: T; provisional: boolean } | null {
  const eligible = images.filter((image) => isSafeMachinePhotoCandidate(image));
  const approvedMain = eligible.find((image) => image.isMain && image.reviewStatus === "approved" && MACHINE_PHOTO_ROLES.has(image.role.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_")));
  if (approvedMain) return { image: approvedMain, provisional: false };
  const knownPhoto = eligible.find((image) => MACHINE_PHOTO_ROLES.has(image.role.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_")));
  const selected = knownPhoto ?? eligible.find((image) => image.isMain) ?? eligible[0];
  return selected ? { image: selected, provisional: true } : null;
}
