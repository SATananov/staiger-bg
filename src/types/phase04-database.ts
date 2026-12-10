/** Database contract for a later, separately approved M10 integration. */
export type Phase04Locale = "bg-BG" | "en-GB" | "el-GR" | "sr-Latn-RS";
export type ReviewState = "draft" | "in_review" | "approved" | "rejected";
export type PublicationState = "draft" | "published" | "archived";
export type ListingKind = "rental" | "sale";

export interface M09SourceEnvelope {
  schemaVersion: 1;
  sourceCheckpointSha256: "3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d";
  sourceEntity: string;
  sourceRecordId: string;
  sourcePayload: Readonly<Record<string, unknown>>;
  sourceSha256: string;
  resolution: "unresolved" | "mapped" | "rejected" | "reviewed";
}

export interface ApprovedPublicListing {
  id: string;
  machineId: string;
  kind: ListingKind;
  listingCode: string;
  locale: Phase04Locale;
  title: string;
  publicationStatus: "published";
  reviewStatus: "approved";
  amount: string | null;
  currency: string | null;
  priceMode: "fixed" | "from" | "on_request" | null;
}
