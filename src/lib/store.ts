/** Everything personal lives here, in this browser only. Nothing in it is ever sent to the server. */
export type Saved = {
  v: 1;
  savedTrips: { label: string; from: string; to: string }[];
  following: { stations: string[]; lines: string[] };
  recent: string[];
  lang: "ms" | "en" | null;
  theme: "light" | "dark" | null;
  /** Random, made on this phone; used only for report limits and votes. */
  deviceId: string;
};

const KEY = "kl-transit:v1";

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 3) | 8).toString(16);
      });

const defaults = (): Saved => ({ v: 1, savedTrips: [], following: { stations: [], lines: [] }, recent: [], lang: null, theme: null, deviceId: uuid() });

const browserStorage = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);

export function loadSaved(storage: Storage | null = browserStorage()): Saved {
  const d = defaults();
  let raw: string | null = null;
  try {
    raw = storage?.getItem(KEY) ?? null;
  } catch {
    return d;
  }
  if (!raw) return d;
  try {
    const p = JSON.parse(raw);
    if (!p || p.v !== 1) return d;
    return {
      v: 1,
      savedTrips: Array.isArray(p.savedTrips) ? p.savedTrips.filter((t: { label?: unknown; from?: unknown; to?: unknown }) => typeof t?.from === "string" && typeof t?.to === "string").map((t: { label?: unknown; from: string; to: string }) => ({ label: String(t.label ?? ""), from: t.from, to: t.to })) : [],
      following: { stations: strings(p.following?.stations), lines: strings(p.following?.lines) },
      recent: strings(p.recent).slice(0, 8),
      lang: p.lang === "ms" || p.lang === "en" ? p.lang : null,
      theme: p.theme === "light" || p.theme === "dark" ? p.theme : null,
      deviceId: typeof p.deviceId === "string" && p.deviceId.length >= 16 ? p.deviceId : d.deviceId,
    };
  } catch {
    return d;
  }
}

export function saveSaved(s: Saved, storage: Storage | null = browserStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function clearSaved(storage: Storage | null = browserStorage()) {
  try {
    storage?.removeItem(KEY);
  } catch {}
}
