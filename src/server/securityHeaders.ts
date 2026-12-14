/** Browser features the app never uses are switched off outright; location only for this site. */
export const PERMISSIONS_POLICY =
  "camera=(), microphone=(), usb=(), bluetooth=(), payment=(), serial=(), hid=(), display-capture=(), geolocation=(self)";

const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * Every response's security headers. Scripts run only with this request's nonce (and what those
 * scripts load, via 'strict-dynamic'); the only outside connections are Supabase and Turnstile.
 */
export function securityHeaders(opts: { nonce: string; supabaseUrl?: string; dev: boolean }): Record<string, string> {
  const supa = opts.supabaseUrl ? new URL(opts.supabaseUrl).origin : null;
  const connect = ["'self'", TURNSTILE, ...(supa ? [supa, supa.replace(/^https:/, "wss:")] : []), ...(opts.dev ? ["ws:"] : [])];
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${opts.nonce}' 'strict-dynamic' ${TURNSTILE}${opts.dev ? " 'unsafe-eval'" : ""}`,
    // Style attributes (React, GSAP) can't carry a nonce; injected styles can't run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connect.join(" ")}`,
    `frame-src ${TURNSTILE}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    ...(opts.dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  return {
    "Content-Security-Policy": csp,
    "Permissions-Policy": PERMISSIONS_POLICY,
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}
