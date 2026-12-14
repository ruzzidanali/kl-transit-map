import type { Saved } from "./store";

export type Platform = "ios-safari" | "ios-app" | "android" | "other";

/** Which install path applies. `standalone` = already running as the installed app. */
export function platformOf(ua: string, standalone: boolean): Platform {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua));
  if (ios) return standalone ? "ios-app" : "ios-safari";
  if (/Android/.test(ua)) return "android";
  return "other";
}

type Handover = Pick<Saved, "savedTrips" | "following" | "lang">;
const MAX_TRIPS = 20;
const MAX_FOLLOWS = 100;
const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

/**
 * iOS keeps the installed app's storage separate from Safari's. This puts saved trips and follows into a
 * link's #fragment (never sent to any server) so the installed app can pick them up on first open.
 */
export function encodeHandover(s: Handover): string {
  return `#import=${b64url(encodeURIComponent(JSON.stringify({ t: s.savedTrips, s: s.following.stations, l: s.following.lines, g: s.lang })))}`;
}

const strs = (x: unknown, max: number) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string" && v.length < 80).slice(0, max) : []);

export function decodeHandover(hash: string): Handover | null {
  const m = /^#import=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const d = JSON.parse(decodeURIComponent(unb64url(m[1])));
    const trips = Array.isArray(d.t) ? d.t : [];
    return {
      savedTrips: trips
        .filter((x: { from?: unknown; to?: unknown }) => typeof x?.from === "string" && typeof x?.to === "string")
        .slice(0, MAX_TRIPS)
        .map((x: { label?: unknown; from: string; to: string }) => ({ label: typeof x.label === "string" ? x.label.slice(0, 40) : "", from: x.from, to: x.to })),
      following: { stations: strs(d.s, MAX_FOLLOWS), lines: strs(d.l, MAX_FOLLOWS) },
      lang: d.g === "ms" || d.g === "en" ? d.g : null,
    };
  } catch {
    return null;
  }
}

export function mergeHandover(cur: Saved, inc: Partial<Handover>): Saved {
  const trips = [...cur.savedTrips];
  for (const t of inc.savedTrips ?? []) if (!trips.some((x) => x.from === t.from && x.to === t.to)) trips.push(t);
  return {
    ...cur,
    savedTrips: trips.slice(0, MAX_TRIPS),
    following: {
      stations: [...new Set([...cur.following.stations, ...(inc.following?.stations ?? [])])],
      lines: [...new Set([...cur.following.lines, ...(inc.following?.lines ?? [])])],
    },
    lang: inc.lang ?? cur.lang,
  };
}
