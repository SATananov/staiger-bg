/** Validate a browser Origin against the host that actually received the request.
 * Next may normalize request.url to localhost even when the browser addressed
 * the same development server through 127.0.0.1. Host remains the authority
 * selected by the request; forwarded protocol is used only for TLS termination.
 */
export function isSameOriginRequest(request: Pick<Request, "url" | "headers">): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.username || parsedOrigin.password || parsedOrigin.pathname !== "/" || parsedOrigin.search || parsedOrigin.hash) return false;
    const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const protocol = forwardedProtocol ? `${forwardedProtocol}:` : new URL(request.url).protocol;
    return parsedOrigin.host.toLowerCase() === host.toLowerCase() && parsedOrigin.protocol === protocol;
  } catch {
    return false;
  }
}
