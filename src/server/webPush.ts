import type { SendFn } from "./push";
import { PUSH_TTL_SEC } from "./push";

let cached: Promise<SendFn | null> | undefined;

/** The real sender (web-push + VAPID). null when the VAPID keys aren't set: alerts are then simply off. */
export function getSender(): Promise<SendFn | null> {
  if (cached) return cached;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) return (cached = Promise.resolve(null));
  cached = import("web-push").then((mod) => {
    const webpush = mod.default ?? mod;
    webpush.setVapidDetails(subject, pub, priv);
    const send: SendFn = (sub, payload) =>
      webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: PUSH_TTL_SEC, urgency: "high" });
    return send;
  });
  return cached;
}
