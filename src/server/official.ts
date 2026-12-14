import type { Network } from "@/lib/network";
import type { ReportKind } from "@/lib/reports/status";
import { cleanNote } from "./checks";
import { notify, type SendFn } from "./push";
import type { PushRepo } from "./pushRepo";
import type { ReportsRepo } from "./repo";

/** How posts name each line, in English and Malay, besides "<name> Line" / "Laluan <name>". */
const LINE_NAMES: Record<string, string[]> = {
  AG: ["ampang"],
  PH: ["sri petaling"],
  KJ: ["kelana jaya"],
  KGL: ["kajang"],
  PYL: ["putrajaya"],
  MR: ["monorail", "monorel"],
  SA: ["shah alam"],
  BRT: ["brt sunway", "sunway"],
};
const CLOSED = ["ditutup", "tutup", "suspended", "suspend", "closed", "henti", "dihentikan", "tergendala"];
const DELAYED = ["lewat", "delay", "delays", "delayed", "gangguan", "disruption", "disrupted", "slow", "perlahan"];

const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9']+/g, " ").trim()} `;
const has = (text: string, w: string) => text.includes(` ${w} `);

/** Which line, station and kind a post is about; null when it names neither a line nor a station. */
export function matchPost(text: string, net: Network): { lineId: string | null; stationId: string | null; kind: ReportKind } | null {
  let t = words(text);
  let lineId: string | null = null;
  for (const line of net.lines) {
    const names = LINE_NAMES[line.id] ?? [];
    const phrases = [...names.flatMap((n) => [`${n} line`, `laluan ${n}`, `lrt ${n}`, `mrt ${n}`]), line.short.toLowerCase()];
    for (const p of phrases.sort((a, b) => b.length - a.length)) {
      if (has(t, p)) {
        lineId ??= line.id;
        // Remove the line's name so "Kajang Line" isn't read as Kajang station.
        t = t.split(` ${p} `).join(" ");
      }
    }
  }
  let stationId: string | null = null;
  let best = 0;
  for (const s of net.stations) {
    const n = words(s.name).trim();
    if (n.length > best && has(t, n)) {
      stationId = s.id;
      best = n.length;
    }
  }
  if (!lineId && !stationId) return null;
  if (lineId && stationId && !net.stations.find((s) => s.id === stationId)!.platforms.some((p) => p.lineId === lineId)) lineId = null;
  const all = words(text);
  const kind: ReportKind = CLOSED.some((w) => has(all, w)) ? "closed" : DELAYED.some((w) => has(all, w)) ? "delayed" : "other";
  return { lineId, stationId, kind };
}

type Tweet = { id: string; text: string; created_at?: string };

/**
 * Read new @MyRapidKL posts and store the ones about the network as official reports.
 * Off (no requests at all) when no X token is configured.
 */
export async function syncOfficial(ctx: { repo: ReportsRepo; net: Network; token: string | undefined; fetchFn: typeof fetch; now: number; push?: { repo: PushRepo; send: SendFn | null } }): Promise<{ added: number; sinceId?: string }> {
  const { repo, net, token, fetchFn, now } = ctx;
  if (!token) return { added: 0 };
  const get = async (url: string) => {
    const res = await fetchFn(url, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`X API ${res.status}`);
    return res.json();
  };
  let userId = await repo.getMeta("x_user_id");
  if (!userId) {
    userId = ((await get("https://api.x.com/2/users/by/username/MyRapidKL")) as { data: { id: string } }).data.id;
    await repo.setMeta("x_user_id", userId);
  }
  const since = await repo.getMeta("x_since_id");
  const q = new URLSearchParams({ max_results: "20", "tweet.fields": "created_at", exclude: "retweets,replies" });
  if (since) q.set("since_id", since);
  const page = (await get(`https://api.x.com/2/users/${userId}/tweets?${q}`)) as { data?: Tweet[]; meta?: { newest_id?: string } };
  let added = 0;
  for (const tw of page.data ?? []) {
    const m = matchPost(tw.text, net);
    if (!m) continue;
    const at = tw.created_at ? Date.parse(tw.created_at) : now;
    const report = { stationId: m.stationId, lineId: m.lineId, kind: m.kind, note: cleanNote(tw.text), source: "official" as const, sourceUrl: `https://x.com/MyRapidKL/status/${tw.id}`, createdAt: at, lastSeenAt: at, status: "confirmed" as const, stillCount: 0, clearedCount: 0, flagCount: 0 };
    const id = await repo.insertReport(report, "", "");
    added++;
    // Official posts are confirmed at once; alert followers if the post is recent (not an old one from a first sync).
    if (ctx.push?.send && now - at < 60 * 60_000 && (await repo.markPushed(id, now))) {
      try {
        await notify({ ...report, id }, { pushRepo: ctx.push.repo, net, send: ctx.push.send, now });
      } catch {}
    }
  }
  if (page.meta?.newest_id) await repo.setMeta("x_since_id", page.meta.newest_id);
  return { added, sinceId: page.meta?.newest_id };
}
