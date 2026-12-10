/** Convert Supabase's SVG data URI to a normalized, safely encoded image URI. */
export function normalizeTotpQrDataUri(value: string): string | null {
  const match = /^data:image\/svg\+xml(?:;utf-?8|;charset=utf-8)?(;base64)?,([\s\S]*)$/i.exec(value);
  if (!match) return null;

  let svg: string;
  try {
    if (match[1]) {
      const binary = atob(match[2]);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      svg = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } else {
      try {
        svg = decodeURIComponent(match[2]);
      } catch {
        // The Supabase SDK prepends `;utf-8,` to raw SVG text. Keep a literal
        // percent sign in that raw payload instead of treating it as URI escape.
        if (!/;utf-?8,/i.test(value.slice(0, value.indexOf(",") + 1))) return null;
        svg = match[2];
      }
    }
  } catch {
    return null;
  }

  if (!/<svg(?:\s|>)/i.test(svg) || !/<\/svg\s*>/i.test(svg)) return null;
  if (/<!DOCTYPE|<!ENTITY|<(?:script|foreignObject)\b|\son[a-z]+\s*=|(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/|javascript:)|url\(\s*["']?(?:https?:|\/\/|javascript:)/i.test(svg)) {
    return null;
  }

  const bytes = new TextEncoder().encode(svg);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}
