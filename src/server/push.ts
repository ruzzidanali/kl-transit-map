import { translate } from "@/i18n/translate";
import { KIND_KEY } from "@/components/reportStyle";
import { klSeconds, type Network } from "@/lib/network";
import type { Report } from "@/lib/reports/status";
import { hashId } from "./checks";
import type { PushRepo, PushSub } from "./pushRepo";

export type { PushSub } from "./pushRepo";
export type SendFn = (sub: PushSub, payload: string) => Promise<{ statusCode: number }>;

export const PUSH_PER_HOUR = 6;
export const PUSH_TTL_SEC = 30 * 60;
export const NEW_SUBS_PER_IP_PER_HOUR = 10;
const MAX_TOPICS = 50;
/** Real browser push services only, so the server can't be pointed at arbitrary hosts. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^(.+\.)?push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^(.+\.)?notify\.windows\.com$/];
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.username && !u.password && (u.port === "" || u.port === "443") && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}
const saltOk = () => (process.env.HASH_SALT ?? "").length >= 16;
const HOUR = 3600_000;

/** Quiet hours in minutes of the day; `from > to` wraps past midnight (23:00–06:00). */
export function inQuiet(quiet: PushSub["quiet"], minutes: number): boolean {
  if (!quiet || quiet.from === quiet.to) return false;
  return quiet.from < quiet.to ? minutes >= quiet.from && minutes < quiet.to : minutes >= quiet.from || minutes < quiet.to;
}

/** Who gets this report: following its station (or its line), not in quiet hours, under the hourly cap. */
export function audience(subs: PushSub[], r: Report, now: number): PushSub[] {
  const minutes = Math.floor(klSeconds(new Date(now)) / 60);
  return subs.filter((s) => {
    const follows = (r.stationId && s.stations.includes(r.stationId)) || (r.lineId && s.lines.includes(r.lineId));
    if (!follows || inQuiet(s.quiet, minutes)) return false;
    return s.sentTimes.filter((t) => now - t < HOUR).length < PUSH_PER_HOUR;
  });
}

/** Plain text only, and never the rider's note: a push can't carry anyone's words or markup. */
export function pushPayload(r: Report, place: string, lang: "ms" | "en"): { title: string; body: string; url: string } {
  const kind = translate(lang, KIND_KEY[r.kind]);
  const title = r.stationId ? translate(lang, "push.title", { kind, s: place }) : translate(lang, "push.titleLine", { kind, l: translate(lang, `line.${r.lineId}` as never) });
  const body = r.source === "official" ? translate(lang, "push.bodyOfficial") : translate(lang, "push.bodyRider", { n: 1 + r.stillCount });
  const url = r.stationId ? `/?station=${encodeURIComponent(r.stationId)}` : `/?line=${encodeURIComponent(r.lineId ?? "")}`;
  return { title, body, url };
}

/** Send to everyone who should hear about this report. Endpoints the push service says are gone get deleted. */
export async function notify(r: Report, ctx: { pushRepo: PushRepo; net: Network; send: SendFn; now: number }): Promise<{ sent: number; removed: number }> {
  const subs = audience(await ctx.pushRepo.forTopics(r.stationId, r.lineId), r, ctx.now);
  const place = r.stationId ? ctx.net.stations.find((s) => s.id === r.stationId)?.name ?? r.stationId : "";
  let sent = 0;
  let removed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        const res = await ctx.send(s, JSON.stringify(pushPayload(r, place, s.lang)));
        if (res.statusCode === 404 || res.statusCode === 410) {
          await ctx.pushRepo.remove(s.endpoint);
          removed++;
        } else if (res.statusCode < 300) {
          await ctx.pushRepo.recordSent(s.endpoint, ctx.now);
          sent++;
        }
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await ctx.pushRepo.remove(s.endpoint);
          removed++;
        }
      }
    }),
  );
  return { sent, removed };
}

export type PushCtx = { pushRepo: PushRepo | null; ip: string; now: number; net: Network; verify: (token: string | undefined, ip: string) => Promise<boolean> };
type Result = { status: number; json: unknown };
const bad = (error: string): Result => ({ status: 400, json: { error } });

function parseQuiet(q: unknown): PushSub["quiet"] {
  if (!q || typeof q !== "object") return null;
  const { from, to } = q as { from?: unknown; to?: unknown };
  const ok = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1440;
  return ok(from) && ok(to) ? { from, to } : null;
}

/**
 * POST /api/push/subscribe — turn alerts on, change what's followed, or the daily re-sync.
 * New phones pass the bot check and a per-network limit; a re-sync of a known phone just refreshes it,
 * and a re-sync of an unknown (expired) phone gets 404 so the app can say alerts were switched off.
 */
export async function handleSubscribe(body: unknown, ctx: PushCtx): Promise<Result> {
  const { pushRepo, net, now } = ctx;
  if (!pushRepo || !saltOk()) return { status: 503, json: { error: "unavailable" } };
  try {
    const b = (body ?? {}) as Record<string, unknown>;
    const sub = (b.subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    if (typeof sub.endpoint !== "string" || sub.endpoint.length > 1000 || !isPushEndpoint(sub.endpoint)) return bad("endpoint");
    if (typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string") return bad("keys");
    const stations = Array.isArray(b.stations) ? b.stations : [];
    const lines = Array.isArray(b.lines) ? b.lines : [];
    if (stations.length + lines.length > MAX_TOPICS) return bad("too many");
    if (!stations.every((s) => typeof s === "string" && net.stations.some((x) => x.id === s))) return bad("station");
    if (!lines.every((l) => typeof l === "string" && net.lines.some((x) => x.id === l))) return bad("line");
    const lang = b.lang === "ms" ? "ms" : "en";
    const existing = await pushRepo.get(sub.endpoint);
    if (b.resync === true && !existing) return { status: 404, json: { error: "expired" } };
    if (!existing) {
      if (!(await ctx.verify(typeof b.turnstileToken === "string" ? b.turnstileToken : undefined, ctx.ip))) return { status: 403, json: { error: "bot" } };
      const ip = hashId(ctx.ip);
      if ((await pushRepo.countNewFromIp(ip, now - HOUR)) >= NEW_SUBS_PER_IP_PER_HOUR) return { status: 429, json: { error: "limit" } };
      await pushRepo.logNewFromIp(ip, now);
    }
    await pushRepo.upsert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, stations: stations as string[], lines: lines as string[], quiet: parseQuiet(b.quiet), lang }, now);
    return { status: 200, json: { ok: true } };
  } catch {
    return { status: 503, json: { error: "unavailable" } };
  }
}

/** POST /api/push/unsubscribe — alerts off: the record is deleted. */
export async function handleUnsubscribe(body: unknown, ctx: PushCtx): Promise<Result> {
  if (!ctx.pushRepo) return { status: 503, json: { error: "unavailable" } };
  const endpoint = (body as { endpoint?: unknown } | null)?.endpoint;
  if (typeof endpoint !== "string") return bad("endpoint");
  try {
    await ctx.pushRepo.remove(endpoint);
    return { status: 200, json: { ok: true } };
  } catch {
    return { status: 503, json: { error: "unavailable" } };
  }
}
