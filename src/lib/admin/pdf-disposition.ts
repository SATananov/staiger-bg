// HTTP headers require a byte-safe fallback. filename* carries the full UTF-8 name.
export function pdfDisposition(original: string | null | undefined, preview: boolean) {
  const name = (original || "document.pdf").replace(/[\p{Cc}"\\/]/gu, "_");
  const fallback = /^[\x20-\x7e]+$/.test(name) ? name : "document.pdf";
  const utf8 = encodeURIComponent(name).replace(/['()*]/g, c =>
    "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${preview ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${utf8}`;
}
