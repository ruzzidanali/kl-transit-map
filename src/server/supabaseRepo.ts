import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Report, Vote } from "@/lib/reports/status";
import type { ReportsRepo } from "./repo";

type Row = {
  id: string; station_id: string | null; line_id: string | null; kind: Report["kind"]; note: string | null;
  source: Report["source"]; source_url: string | null; created_at: string; last_seen_at: string;
  status: Report["status"]; still_count: number; cleared_count: number; flag_count: number;
};
const iso = (ms: number) => new Date(ms).toISOString();
const toReport = (r: Row): Report => ({
  id: r.id, stationId: r.station_id, lineId: r.line_id, kind: r.kind, note: r.note, source: r.source, sourceUrl: r.source_url,
  createdAt: Date.parse(r.created_at), lastSeenAt: Date.parse(r.last_seen_at), status: r.status,
  stillCount: r.still_count, clearedCount: r.cleared_count, flagCount: r.flag_count,
});
function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** The real store. Server-only: uses the service-role key, which bypasses row-level security. */
export class SupabaseRepo implements ReportsRepo {
  constructor(private db: SupabaseClient) {}

  async findActiveDuplicate(stationId: string, lineId: string | null, kind: Report["kind"], sinceMs: number) {
    let q = this.db.from("reports").select("*").eq("source", "rider").eq("station_id", stationId).eq("kind", kind)
      .gte("last_seen_at", iso(sinceMs)).not("status", "in", "(cleared,hidden)").order("last_seen_at", { ascending: false }).limit(1);
    q = lineId ? q.eq("line_id", lineId) : q.is("line_id", null);
    const rows = must(await q) as Row[];
    return rows[0] ? toReport(rows[0]) : null;
  }
  async insertReport(r: Omit<Report, "id">, device: string, ip: string) {
    const row = must(
      await this.db.from("reports").insert({
        station_id: r.stationId, line_id: r.lineId, kind: r.kind, note: r.note, source: r.source, source_url: r.sourceUrl,
        created_at: iso(r.createdAt), last_seen_at: iso(r.lastSeenAt), status: r.status,
        still_count: r.stillCount, cleared_count: r.clearedCount, flag_count: r.flagCount,
      }).select("id").single(),
    ) as { id: string };
    if (device) must(await this.db.from("report_devices").insert({ report_id: row.id, station_id: r.stationId ?? "", device_hash: device, ip_hash: ip, at: iso(r.createdAt), reporter: true }));
    return row.id;
  }
  async logContribution(id: string, stationId: string, device: string, ip: string, at: number) {
    must(await this.db.from("report_devices").insert({ report_id: id, station_id: stationId, device_hash: device, ip_hash: ip, at: iso(at), reporter: false }));
  }
  async reporterOf(id: string) {
    const rows = must(await this.db.from("report_devices").select("device_hash, ip_hash").eq("report_id", id).eq("reporter", true).limit(1)) as { device_hash: string; ip_hash: string }[];
    return rows[0] ? { device: rows[0].device_hash, ip: rows[0].ip_hash } : null;
  }
  async addVote(id: string, device: string, vote: Vote["vote"], at: number, ip: string) {
    must(await this.db.from("votes").upsert({ report_id: id, device_hash: device, ip_hash: ip, vote, created_at: iso(at) }, { onConflict: "report_id,device_hash,vote" }));
  }
  async votesOf(id: string) {
    const rows = must(await this.db.from("votes").select("device_hash, ip_hash, vote, created_at").eq("report_id", id)) as { device_hash: string; ip_hash: string; vote: Vote["vote"]; created_at: string }[];
    return rows.map((v) => ({ device: v.device_hash, ip: v.ip_hash, vote: v.vote, at: Date.parse(v.created_at) }));
  }
  async countVotes(q: { ip: string; reportId?: string; sinceMs: number }) {
    let s = this.db.from("votes").select("report_id", { count: "exact", head: true }).eq("ip_hash", q.ip).gte("created_at", iso(q.sinceMs));
    if (q.reportId) s = s.eq("report_id", q.reportId);
    const res = await s;
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  }
  async getReport(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const rows = must(await this.db.from("reports").select("*").eq("id", id).limit(1)) as Row[];
    return rows[0] ? toReport(rows[0]) : null;
  }
  async updateComputed(id: string, f: Pick<Report, "status" | "stillCount" | "clearedCount" | "flagCount" | "lastSeenAt"> & { note?: null }) {
    const row: Record<string, unknown> = { status: f.status, still_count: f.stillCount, cleared_count: f.clearedCount, flag_count: f.flagCount, last_seen_at: iso(f.lastSeenAt) };
    if (f.note === null) row.note = null;
    must(await this.db.from("reports").update(row).eq("id", id));
  }
  async countReports(q: { device?: string; ip?: string; stationId?: string; sinceMs: number }) {
    let s = this.db.from("report_devices").select("report_id", { count: "exact", head: true }).gte("at", iso(q.sinceMs));
    if (q.device) s = s.eq("device_hash", q.device);
    if (q.ip) s = s.eq("ip_hash", q.ip);
    if (q.stationId) s = s.eq("station_id", q.stationId);
    const res = await s;
    if (res.error) throw new Error(res.error.message);
    return res.count ?? 0;
  }
  async deleteOlderThan(ms: number) {
    const rows = must(await this.db.from("reports").delete().lt("created_at", iso(ms)).select("id")) as { id: string }[];
    return rows.length;
  }
  async getMeta(key: string) {
    const rows = must(await this.db.from("meta").select("value").eq("key", key).limit(1)) as { value: string }[];
    return rows[0]?.value ?? null;
  }
  async setMeta(key: string, value: string) {
    must(await this.db.from("meta").upsert({ key, value }));
  }
}

let cached: SupabaseRepo | null | undefined;
/** null when the Supabase env vars are not set: the API then answers 503 and the app shows reports as unavailable. */
export function getRepo(): ReportsRepo | null {
  if (cached !== undefined) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  cached = url && key ? new SupabaseRepo(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })) : null;
  return cached;
}
