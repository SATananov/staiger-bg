import sharp from "sharp";
import type { Metadata } from "sharp";
import { MEDIA_BUCKETS, MEDIA_LIMITS } from "./buckets.ts";
import { sha256 } from "./object-path.ts";
import type { MediaKind, SupportedMediaMime, ValidatedMediaFile } from "./types.ts";

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaValidationError";
  }
}

const signatures: Array<{ mime: SupportedMediaMime; extension: ValidatedMediaFile["extension"]; matches: (bytes: Buffer) => boolean }> = [
  { mime: "image/jpeg", extension: "jpg", matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", extension: "png", matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mime: "image/webp", extension: "webp", matches: (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
  { mime: "application/pdf", extension: "pdf", matches: (b) => b.length >= 8 && b.toString("ascii", 0, 5) === "%PDF-" },
];

const extensions: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

function safeOriginalFilename(filename: string): string {
  if (filename.length < 1 || filename.length > 255 || filename === "." || filename === "..") {
    throw new MediaValidationError("Filename must be 1–255 characters.");
  }
  if (/[\\/\u0000-\u001f\u007f]/u.test(filename) || filename.trim() !== filename) {
    throw new MediaValidationError("Filename contains a path separator, control character, or unsafe whitespace.");
  }
  const extension = filename.split(".").pop()?.toLowerCase();
  if (!extension || !extensions[extension]) throw new MediaValidationError("Filename extension is unsupported.");
  return filename;
}

function detectMime(bytes: Buffer): (typeof signatures)[number] {
  const signature = signatures.find((candidate) => candidate.matches(bytes));
  if (!signature) throw new MediaValidationError("File signature is not a supported image or PDF.");
  return signature;
}

function validatePdfConservative(bytes: Buffer): void {
  const tail = bytes.subarray(Math.max(0, bytes.length - 2048)).toString("latin1");
  if (!/%%EOF\s*$/.test(tail)) throw new MediaValidationError("PDF is incomplete or has no final EOF marker.");
  // This deliberately accepts only a conservative, inspectable PDF subset.
  // Compressed/object streams can conceal active actions and are rejected.
  const body = bytes.toString("latin1");
  if (/\/(?:JavaScript|JS|Launch|OpenAction|AA|EmbeddedFiles|EmbeddedFile|RichMedia|SubmitForm|ImportData|GoToR)\b/i.test(body)) {
    throw new MediaValidationError("PDF contains a prohibited active-content marker.");
  }
  if (/\bstream\b|\/Filter\b|\/ObjStm\b|\/XRef\b/i.test(body)) {
    throw new MediaValidationError("PDF streams are not accepted until a structural parser can inspect decoded content.");
  }
  const xrefMatch = [...body.matchAll(/(?:^|\r?\n)xref\r?\n(\d+)\s+(\d+)\s+((?:\d{10}\s+\d{5}\s+[nf]\s*\r?\n)+)/g)].at(-1);
  const startXref = body.match(/startxref\s+(\d+)\s*%%EOF\s*$/);
  const xrefPrefixLength = xrefMatch ? (xrefMatch[0].charCodeAt(0) === 13 ? 2 : xrefMatch[0].charCodeAt(0) === 10 ? 1 : 0) : 0;
  const xrefOffset = xrefMatch ? xrefMatch.index! + xrefPrefixLength : -1;
  const startObject = xrefMatch ? Number(xrefMatch[1]) : 0;
  const declaredObjects = xrefMatch ? Number(xrefMatch[2]) : 0;
  const entries = xrefMatch ? xrefMatch[3]!.trimEnd().split(/\r?\n/) : [];
  const offsetsValid = Boolean(xrefMatch && entries.length === declaredObjects
    && entries.every((entry, index) => {
      if (entry.trimEnd().endsWith(" f")) return index === 0;
      const offset = Number(entry.slice(0, 10));
      const objectNumber = startObject + index;
      return body.slice(offset).startsWith(String(objectNumber) + " 0 obj");
    }));
  if (!/%PDF-1\.[0-7]/.test(body) || !xrefMatch || !startXref
    || Number(startXref[1]) !== xrefOffset || !offsetsValid
    || !/\/Type\s*\/Catalog\b/.test(body) || !/\/Type\s*\/Pages\b/.test(body)
    || !/\/Type\s*\/Page\b/.test(body) || !/trailer\s*<<[\s\S]*?>>\s*startxref\s+\d+\s*%%EOF\s*$/.test(body)) {
    throw new MediaValidationError("PDF structure is incomplete or not in the supported inspectable subset.");
  }
}

export async function validateMediaFile(input: {
  bytes: Buffer;
  originalFilename: string;
  declaredMimeType?: string | null;
  mediaKind: MediaKind;
}): Promise<ValidatedMediaFile> {
  const { bytes, mediaKind } = input;
  const originalFilename = safeOriginalFilename(input.originalFilename);
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new MediaValidationError("File is empty.");
  const isDocument = mediaKind === "document" || mediaKind === "private_document";
  const maxBytes = isDocument
    ? MEDIA_LIMITS.maxDocumentBytes
    : mediaKind === "category"
      ? MEDIA_BUCKETS.categoryImages.maxBytes
      : mediaKind === "company"
        ? MEDIA_BUCKETS.companyAssets.maxBytes
        : mediaKind === "project"
          ? MEDIA_BUCKETS.projectImages.maxBytes
          : MEDIA_LIMITS.maxImageBytes;
  if (bytes.length > maxBytes) throw new MediaValidationError(`File exceeds the ${maxBytes}-byte limit.`);

  const detected = detectMime(bytes);
  if (isDocument !== (detected.mime === "application/pdf")) {
    throw new MediaValidationError(isDocument ? "This media kind accepts PDF only." : "This media kind accepts JPEG, PNG, or WebP only.");
  }
  const extension = originalFilename.split(".").pop()?.toLowerCase() ?? "";
  if (extensions[extension] !== detected.mime) throw new MediaValidationError("File extension does not match the detected file content.");
  const declared = input.declaredMimeType?.toLowerCase().trim();
  if (declared && declared !== "application/octet-stream" && declared !== detected.mime && !(declared === "image/jpg" && detected.mime === "image/jpeg")) {
    throw new MediaValidationError("Declared MIME type does not match the detected file content.");
  }

  if (detected.mime === "application/pdf") {
    validatePdfConservative(bytes);
    return {
      bytes, originalFilename, mimeType: detected.mime, extension: detected.extension,
      sha256: sha256(bytes), byteSize: bytes.length, width: null, height: null, hasAlpha: false,
    };
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(bytes, { failOn: "error", limitInputPixels: MEDIA_LIMITS.maxPixels, animated: false }).metadata();
  } catch {
    throw new MediaValidationError("Image bytes are corrupted or cannot be decoded safely.");
  }
  if (metadata.format !== detected.mime.slice("image/".length) && !(detected.mime === "image/jpeg" && metadata.format === "jpeg")) {
    throw new MediaValidationError("Decoded image format does not match its signature.");
  }
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (!width || !height || width > MEDIA_LIMITS.maxDimension || height > MEDIA_LIMITS.maxDimension || width * height > MEDIA_LIMITS.maxPixels) {
    throw new MediaValidationError("Image dimensions exceed the safe decoding limits.");
  }
  if ((metadata.pages ?? 1) > 1) throw new MediaValidationError("Animated or multi-page images are not accepted.");
  return {
    bytes, originalFilename, mimeType: detected.mime, extension: detected.extension,
    sha256: sha256(bytes), byteSize: bytes.length, width, height, hasAlpha: metadata.hasAlpha ?? false,
  };
}

