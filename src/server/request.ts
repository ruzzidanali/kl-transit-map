import type { Network } from "@/lib/network";
import { loadNetwork } from "@/lib/loadNetwork";

/** The caller's address as Vercel reports it. Only ever stored hashed. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "0.0.0.0";
}

let net: { at: number; p: Promise<Network> } | null = null;
/** The network, kept for a day per server instance. */
export function serverNetwork(): Promise<Network> {
  if (!net || Date.now() - net.at > 86_400_000) net = { at: Date.now(), p: loadNetwork().then((l) => l.network) };
  return net.p;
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
