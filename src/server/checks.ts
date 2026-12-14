import { createHash } from "node:crypto";
import { NOTE_MAX } from "@/lib/reports/rules";
import { PROFANITY } from "./profanity";

export { distanceM } from "@/lib/geo";

/** What the server keeps instead of a device id or an IP. */
export function hashId(v: string): string {
  return createHash("sha256").update(`${process.env.HASH_SALT ?? ""}:${v}`).digest("hex");
}

const words = PROFANITY.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const PROFANE = new RegExp(`(^|[^\\p{L}])(${words})(?=$|[^\\p{L}])`, "giu");

/** Trim, drop links, mask rude words, cap the length. Empty → null. */
export function cleanNote(s: unknown): string | null {
  if (typeof s !== "string") return null;
  const out = s
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(PROFANE, (_, pre: string, w: string) => pre + "•".repeat(w.length))
    .slice(0, NOTE_MAX)
    .trim();
  return out ? out : null;
}

/** Cloudflare Turnstile. With no secret configured (development) the check is skipped. */
export async function verifyTurnstile(token: string | undefined, ip: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const res = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
