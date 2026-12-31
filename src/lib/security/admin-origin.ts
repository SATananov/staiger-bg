/** Browser-cookie admin mutations must originate on an explicitly trusted site. */
type OriginRequest = Pick<Request, "headers">;
type OriginConfig = { siteUrl?: string; extraOrigins?: string; development?: boolean };

function parseOrigin(value: string): URL | null {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

function loopback(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

export function isAllowedAdminMutationOrigin(
  request: OriginRequest,
  config: OriginConfig = {
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    extraOrigins: process.env.STAIGER_ADMIN_ALLOWED_ORIGINS,
    development: process.env.NODE_ENV === "development",
  },
): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!origin || !host || (fetchSite !== null && fetchSite !== "same-origin")) return false;

  const parsed = parseOrigin(origin);
  if (!parsed || origin !== parsed.origin || host.toLowerCase() !== parsed.host.toLowerCase()) return false;
  if (config.development && loopback(parsed.hostname)) return true;

  let site: URL;
  try {
    if (!config.siteUrl) return false;
    site = new URL(config.siteUrl);
    if ((site.protocol !== "https:" && !(site.protocol === "http:" && loopback(site.hostname))) || site.username || site.password) return false;
  } catch {
    return false;
  }
  if (parsed.origin === site.origin) return true;
  return (config.extraOrigins ?? "").split(",").some(value => {
    const allowed = parseOrigin(value.trim());
    return allowed?.protocol === "https:" && allowed.origin === parsed.origin;
  });
}
