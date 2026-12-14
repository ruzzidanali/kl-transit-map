import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "klt_admin";
export const SESSION_MS = 12 * 3600_000;
const MIN_PASSWORD = 12;

const sha = (s: string) => createHash("sha256").update(s).digest();
const password = () => {
  const p = process.env.ADMIN_PASSWORD ?? "";
  return p.length >= MIN_PASSWORD ? p : null;
};
/** Changing ADMIN_PASSWORD (or HASH_SALT) changes the key, which logs every session out. */
const key = (p: string) => sha(`${p}:${process.env.HASH_SALT ?? ""}`);

/** Constant-time comparison; always false when no strong admin password is configured. */
export function checkPassword(given: string): boolean {
  const p = password();
  if (!p || typeof given !== "string") return false;
  return timingSafeEqual(sha(given), sha(p));
}

/** `<expiry ms>.<hmac>`; holds nothing but the expiry. */
export function signSession(now: number): string {
  const p = password();
  if (!p) return "";
  const exp = String(now + SESSION_MS);
  return `${exp}.${createHmac("sha256", key(p)).update(exp).digest("base64url")}`;
}

export function verifySession(cookie: string | undefined, now: number): boolean {
  const p = password();
  if (!p || !cookie) return false;
  const [exp, sig] = cookie.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < now) return false;
  const want = createHmac("sha256", key(p)).update(exp).digest();
  const got = Buffer.from(sig, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}

export function sessionCookie(value: string, maxAgeSec: number): string {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSec}`;
}
