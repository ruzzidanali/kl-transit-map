import type { Network } from "@/lib/network";
import { loadNetwork } from "@/lib/loadNetwork";

/** The caller's address as Vercel reports it. Only ever stored hashed. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "0.0.0.0";
}

let net: { at: number; p: ReturnType<typeof loadNetwork> } | null = null;
/** The network (and where it came from), kept for a day per server instance. A failed load is retried next time. */
export function serverLoad(): ReturnType<typeof loadNetwork> {
  if (!net || Date.now() - net.at > 86_400_000) {
    const p = loadNetwork();
    net = { at: Date.now(), p };
    p.catch(() => (net = null));
  }
  return net.p;
}
export function serverNetwork(): Promise<Network> {
  return serverLoad().then((l) => l.network);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Scheduled jobs send `Authorization: Bearer $CRON_SECRET`. */
export function cronAllowed(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}
