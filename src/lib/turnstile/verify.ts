export const turnstileActions = ["rental", "service", "sales", "transport", "contact"] as const;
export type TurnstileAction = typeof turnstileActions[number];
export const officialTestSecrets = [
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
];

export async function verifyTurnstileToken(input: {
  token: unknown; secret: string; action: TurnstileAction; hostnames: readonly string[];
  allowTestKeys: boolean; fetcher?: typeof fetch;
}): Promise<"valid" | "invalid" | "unavailable"> {
  if (!input.secret || (!input.allowTestKeys && officialTestSecrets.includes(input.secret))) return "unavailable";
  if (typeof input.token !== "string" || !input.token || input.token.length > 2048) return "invalid";
  try {
    const response = await (input.fetcher ?? fetch)("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: new URLSearchParams({ secret: input.secret, response: input.token }),
      signal: AbortSignal.timeout(8000), cache: "no-store",
    });
    if (!response.ok) return "unavailable";
    const result = await response.json() as { success?: boolean; hostname?: string; action?: string };
    if (result.success !== true) return "invalid";
    // Cloudflare test keys return example.com and omit action.
    if (input.allowTestKeys && input.secret === officialTestSecrets[0] &&
        result.hostname === "example.com" && !result.action) return "valid";
    if (result.action !== input.action || !result.hostname || !input.hostnames.includes(result.hostname.toLowerCase())) return "invalid";
    return "valid";
  } catch { return "unavailable"; }
}
