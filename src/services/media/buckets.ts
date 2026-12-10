export const MEDIA_BUCKETS = {
  machineImages: {
    id: "machine-images",
    purpose: "Publicly approved machine image derivatives; private bucket.",
    maxBytes: 20 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  machineDocuments: {
    id: "machine-documents",
    purpose: "Machine technical PDFs; private bucket with controlled signed access.",
    maxBytes: 25 * 1024 * 1024,
    mimeTypes: ["application/pdf"],
  },
  categoryImages: {
    id: "category-images",
    purpose: "Approved category image derivatives; private bucket.",
    maxBytes: 12 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  companyAssets: {
    id: "company-assets",
    purpose: "Approved company image assets; private bucket.",
    maxBytes: 10 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  projectImages: {
    id: "project-images",
    purpose: "Approved project image derivatives; private bucket.",
    maxBytes: 20 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
  },
  mediaOriginals: {
    id: "media-originals",
    purpose: "Immutable image source files; private and never served directly.",
    maxBytes: 25 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
  },
  privateDocuments: {
    id: "private-documents",
    purpose: "Confidential PDFs; owner/server access only, never public URLs.",
    maxBytes: 25 * 1024 * 1024,
    mimeTypes: ["application/pdf"],
  },
} as const;

export type MediaBucketId = (typeof MEDIA_BUCKETS)[keyof typeof MEDIA_BUCKETS]["id"];

export const MEDIA_LIMITS = {
  maxImageBytes: 20 * 1024 * 1024,
  maxDocumentBytes: 25 * 1024 * 1024,
  maxPixels: 40_000_000,
  maxDimension: 20_000,
  main: { width: 1600, height: 1200, quality: 82 },
  thumbnail: { width: 400, height: 300, quality: 78 },
} as const;
