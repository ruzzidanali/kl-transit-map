import { describe, expect, it } from "vitest";
import { PERMISSIONS_POLICY, securityHeaders } from "@/server/securityHeaders";

const h = securityHeaders({ nonce: "abc", supabaseUrl: "https://xyz.supabase.co", dev: false });
const csp = h["Content-Security-Policy"];
const directive = (name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) ?? "";

describe("security headers", () => {
  it("only lets the app's own scripts and Turnstile run", () => {
    expect(directive("script-src")).toContain("'nonce-abc'");
    expect(directive("script-src")).toContain("'strict-dynamic'");
    expect(directive("script-src")).toContain("https://challenges.cloudflare.com");
    expect(directive("script-src")).not.toContain("'unsafe-inline'");
    expect(directive("script-src")).not.toContain("'unsafe-eval'");
  });
  it("only connects to itself, Supabase and Turnstile", () => {
    expect(directive("connect-src")).toContain("https://xyz.supabase.co");
    expect(directive("connect-src")).toContain("wss://xyz.supabase.co");
    expect(directive("frame-src")).toBe("frame-src https://challenges.cloudflare.com");
  });
  it("locks down everything else", () => {
    for (const d of ["object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"]) expect(csp).toContain(d);
    expect(h["Permissions-Policy"]).toBe("camera=(), microphone=(), usb=(), bluetooth=(), payment=(), serial=(), hid=(), display-capture=(), geolocation=(self)");
    expect(PERMISSIONS_POLICY).toBe(h["Permissions-Policy"]);
    expect(h["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains");
    expect(h["Referrer-Policy"]).toBe("no-referrer");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Cross-Origin-Opener-Policy"]).toBe("same-origin");
  });
  it("works without Supabase configured", () => {
    const c = securityHeaders({ nonce: "n", dev: false })["Content-Security-Policy"];
    expect(c).toContain("connect-src 'self' https://challenges.cloudflare.com");
  });
});
