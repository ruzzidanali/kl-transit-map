import type { SupabaseClient } from "@supabase/supabase-js";
import type { PushRepo, PushSub } from "./pushRepo";

type Row = { endpoint: string; p256dh: string; auth: string; stations: string[]; lines: string[]; quiet_from: number | null; quiet_to: number | null; lang: "ms" | "en"; created_at: string; last_seen_at: string; sent_times: number[] };
const iso = (ms: number) => new Date(ms).toISOString();
const HOUR = 3600_000;
const toSub = (r: Row): PushSub => ({
  endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth, stations: r.stations ?? [], lines: r.lines ?? [],
  quiet: r.quiet_from == null || r.quiet_to == null ? null : { from: r.quiet_from, to: r.quiet_to },
  lang: r.lang, createdAt: Date.parse(r.created_at), lastSeenAt: Date.parse(r.last_seen_at), sentTimes: r.sent_times ?? [],
});
function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** Push subscriptions in Supabase (server-only table; service-role key). */
export class SupabasePushRepo implements PushRepo {
  constructor(private db: SupabaseClient) {}
  async upsert(s: Omit<PushSub, "createdAt" | "lastSeenAt" | "sentTimes"> & Partial<Pick<PushSub, "sentTimes">>, now: number) {
    must(
      await this.db.from("push_subscriptions").upsert(
        { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, stations: s.stations, lines: s.lines, quiet_from: s.quiet?.from ?? null, quiet_to: s.quiet?.to ?? null, lang: s.lang, last_seen_at: iso(now) },
        { onConflict: "endpoint" },
      ),
    );
  }
  async get(endpoint: string) {
    const rows = must(await this.db.from("push_subscriptions").select("*").eq("endpoint", endpoint).limit(1)) as Row[];
    return rows[0] ? toSub(rows[0]) : null;
  }
  async remove(endpoint: string) {
    must(await this.db.from("push_subscriptions").delete().eq("endpoint", endpoint));
  }
  async forTopics(stationId: string | null, lineId: string | null) {
    const ors = [stationId ? `stations.cs.{${stationId}}` : "", lineId ? `lines.cs.{${lineId}}` : ""].filter(Boolean);
    if (!ors.length) return [];
    const rows = must(await this.db.from("push_subscriptions").select("*").or(ors.join(",")).limit(5000)) as Row[];
    return rows.map(toSub);
  }
  async recordSent(endpoint: string, at: number) {
    const cur = await this.get(endpoint);
    if (!cur) return;
    must(await this.db.from("push_subscriptions").update({ sent_times: [...cur.sentTimes.filter((t) => at - t < HOUR), at] }).eq("endpoint", endpoint));
  }
  async countNewFromIp(ipHash: string, sinceMs: number) {
    const res = await this.db.from("push_ip_log").select("ip_hash", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("at", iso(sinceMs));
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  }
  async logNewFromIp(ipHash: string, at: number) {
    must(await this.db.from("push_ip_log").insert({ ip_hash: ipHash, at: iso(at) }));
  }
  async deleteStale(beforeMs: number) {
    const rows = must(await this.db.from("push_subscriptions").delete().lt("last_seen_at", iso(beforeMs)).select("endpoint")) as { endpoint: string }[];
    must(await this.db.from("push_ip_log").delete().lt("at", iso(Date.now() - 86_400_000)));
    return rows.length;
  }
}
