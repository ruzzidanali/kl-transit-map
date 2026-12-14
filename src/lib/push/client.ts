import type { Platform } from "@/lib/install";

export type AlertsMode = "install-first" | "ready" | "unsupported" | "unavailable";

/** What the Alerts screen can offer on this phone. iPhone Safari must install first (Apple's rule). */
export function alertsMode(p: Platform, supported: boolean, vapid: boolean): AlertsMode {
  if (p === "ios-safari") return "install-first";
  if (!supported) return "unsupported";
  if (!vapid) return "unavailable";
  return "ready";
}

/** The installed app re-syncs at most once a day; that's how the server knows the phone still uses alerts. */
export function needsResync(lastSync: number, now: number): boolean {
  return now - lastSync > 24 * 3600_000;
}

export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export type AlertTopics = { stations: string[]; lines: string[]; quiet: { from: number; to: number } | null; lang: "ms" | "en" };

const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

async function post(path: string, body: unknown) {
  try {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return res.status;
  } catch {
    return 0;
  }
}

/** Asks for permission (only here, on the rider's tap), subscribes, and tells the server what this phone follows. */
export async function turnOnAlerts(vapidKey: string, topics: AlertTopics, turnstileToken?: string): Promise<"on" | "denied" | "failed"> {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return "denied";
    const reg = await withTimeout(navigator.serviceWorker.ready, 10_000);
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource }));
    const status = await post("/api/push/subscribe", { subscription: sub.toJSON(), ...topics, turnstileToken });
    return status === 200 ? "on" : "failed";
  } catch {
    return "failed";
  }
}

/** Sends the current follows (after a change) or the daily re-sync. "expired" = the server had deleted this phone. */
export async function syncAlerts(topics: AlertTopics, resync: boolean): Promise<"ok" | "expired" | "failed"> {
  try {
    const reg = await withTimeout(navigator.serviceWorker.ready, 10_000);
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return "expired";
    const status = await post("/api/push/subscribe", { subscription: sub.toJSON(), ...topics, resync });
    return status === 200 ? "ok" : status === 404 ? "expired" : "failed";
  } catch {
    return "failed";
  }
}

/** Alerts off: unsubscribe here and delete the record on the server. */
export async function turnOffAlerts(): Promise<void> {
  try {
    const reg = await withTimeout(navigator.serviceWorker.ready, 10_000);
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await post("/api/push/unsubscribe", { endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch {}
}
