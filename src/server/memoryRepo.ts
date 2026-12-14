import type { Report, Vote } from "@/lib/reports/status";
import type { ReportsRepo } from "./repo";

type Contribution = { reportId: string; stationId: string; device: string; ip: string; at: number; reporter: boolean };

/** In-memory repo for tests (and a local fallback while developing). */
export class MemoryRepo implements ReportsRepo {
  private reports = new Map<string, Report>();
  private contributions: Contribution[] = [];
  private votes = new Map<string, (Vote & { id: string })[]>();
  private meta = new Map<string, string>();
  private loginFailures: { ip: string; at: number }[] = [];
  private seq = 0;

  async findActiveDuplicate(stationId: string, lineId: string | null, kind: Report["kind"], sinceMs: number) {
    for (const r of this.reports.values())
      if (r.source === "rider" && r.stationId === stationId && r.lineId === lineId && r.kind === kind && r.lastSeenAt >= sinceMs && r.status !== "cleared" && r.status !== "hidden") return r;
    return null;
  }
  async insertReport(r: Omit<Report, "id">, device: string, ip: string) {
    const id = `r${++this.seq}`;
    this.reports.set(id, { ...r, id });
    if (device) this.contributions.push({ reportId: id, stationId: r.stationId ?? "", device, ip, at: r.createdAt, reporter: true });
    return id;
  }
  async logContribution(id: string, stationId: string, device: string, ip: string, at: number) {
    this.contributions.push({ reportId: id, stationId, device, ip, at, reporter: false });
  }
  async reporterOf(id: string) {
    const c = this.contributions.find((x) => x.reportId === id && x.reporter);
    return c ? { device: c.device, ip: c.ip } : null;
  }
  async addVote(id: string, device: string, vote: Vote["vote"], at: number, ip: string) {
    const list = this.votes.get(id) ?? [];
    if (!list.some((v) => v.device === device && v.vote === vote)) list.push({ id, device, vote, at, ip });
    else for (const v of list) if (v.device === device && v.vote === vote) v.at = at;
    this.votes.set(id, list);
  }
  async votesOf(id: string) {
    return (this.votes.get(id) ?? []).map(({ device, vote, at, ip }) => ({ device, vote, at, ip }));
  }
  async countVotes(q: { ip: string; reportId?: string; sinceMs: number }) {
    let n = 0;
    for (const [rid, list] of this.votes) if (!q.reportId || rid === q.reportId) n += list.filter((v) => v.ip === q.ip && v.at >= q.sinceMs).length;
    return n;
  }
  async getReport(id: string) {
    return this.reports.get(id) ?? null;
  }
  async updateComputed(id: string, fields: Pick<Report, "status" | "stillCount" | "clearedCount" | "flagCount" | "lastSeenAt"> & { note?: null }) {
    const r = this.reports.get(id);
    if (r) this.reports.set(id, { ...r, ...fields });
  }
  async countReports(q: { device?: string; ip?: string; stationId?: string; sinceMs: number }) {
    return this.contributions.filter((c) => c.at >= q.sinceMs && (!q.device || c.device === q.device) && (!q.ip || c.ip === q.ip) && (!q.stationId || c.stationId === q.stationId)).length;
  }
  async deleteOlderThan(ms: number) {
    let n = 0;
    for (const [id, r] of this.reports)
      if (r.createdAt < ms) {
        this.reports.delete(id);
        this.votes.delete(id);
        n++;
      }
    this.contributions = this.contributions.filter((c) => this.reports.has(c.reportId));
    return n;
  }
  async listForAdmin(sinceMs: number) {
    const out = [];
    for (const r of this.reports.values()) {
      if (r.createdAt < sinceMs) continue;
      out.push({ ...r, networkCount: (await this.networkReports(r.id, sinceMs)).length });
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }
  async moderate(id: string, action: "hide" | "unhide" | "delete") {
    const r = this.reports.get(id);
    if (!r) return;
    if (action === "delete") {
      this.reports.delete(id);
      this.votes.delete(id);
      this.contributions = this.contributions.filter((c) => c.reportId !== id);
    } else if (action === "hide") this.reports.set(id, { ...r, moderated: true, status: "hidden", note: null });
    else this.reports.set(id, { ...r, moderated: false });
  }
  async networkReports(id: string, sinceMs: number) {
    const ip = this.contributions.find((c) => c.reportId === id && c.reporter)?.ip;
    if (!ip) return [];
    return [...new Set(this.contributions.filter((c) => c.reporter && c.ip === ip && c.at >= sinceMs && this.reports.has(c.reportId)).map((c) => c.reportId))];
  }
  async countLoginFailures(ip: string, sinceMs: number) {
    return this.loginFailures.filter((f) => f.ip === ip && f.at >= sinceMs).length;
  }
  async logLoginFailure(ip: string, at: number) {
    this.loginFailures.push({ ip, at });
  }
  async trimLoginFailures(now: number) {
    const before = this.loginFailures.length;
    this.loginFailures = this.loginFailures.filter((f) => now - f.at < 86_400_000);
    return before - this.loginFailures.length;
  }
  async markPushed(id: string, at: number) {
    const r = this.reports.get(id);
    if (!r || r.pushedAt) return false;
    this.reports.set(id, { ...r, pushedAt: at });
    return true;
  }
  async getMeta(key: string) {
    return this.meta.get(key) ?? null;
  }
  async setMeta(key: string, value: string) {
    this.meta.set(key, value);
  }
  /** Everything stored, for tests that check nothing personal is kept. */
  dump() {
    return { reports: [...this.reports.values()], contributions: this.contributions, votes: [...this.votes.values()].flat() };
  }
}
