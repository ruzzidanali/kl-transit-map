/** One phone that turned alerts on. Nothing else about the phone or its owner is kept. */
export type PushSub = {
  endpoint: string;
  p256dh: string;
  auth: string;
  stations: string[];
  lines: string[];
  /** Minutes of the day (KL time); null = no quiet hours. */
  quiet: { from: number; to: number } | null;
  lang: "ms" | "en";
  createdAt: number;
  lastSeenAt: number;
  /** When pushes were sent in the last hour (for the hourly cap). */
  sentTimes: number[];
};

export interface PushRepo {
  /** Insert or update by endpoint; sets lastSeenAt = now. */
  upsert(s: Omit<PushSub, "createdAt" | "lastSeenAt" | "sentTimes"> & Partial<Pick<PushSub, "sentTimes">>, now: number): Promise<void>;
  get(endpoint: string): Promise<PushSub | null>;
  remove(endpoint: string): Promise<void>;
  forTopics(stationId: string | null, lineId: string | null): Promise<PushSub[]>;
  recordSent(endpoint: string, at: number): Promise<void>;
  /** New subscriptions from one hashed network address since `sinceMs` (flood limit). */
  countNewFromIp(ipHash: string, sinceMs: number): Promise<number>;
  logNewFromIp(ipHash: string, at: number): Promise<void>;
  deleteStale(beforeMs: number): Promise<number>;
}

const HOUR = 3600_000;

export class MemoryPushRepo implements PushRepo {
  private subs = new Map<string, PushSub>();
  private ipLog: { ip: string; at: number }[] = [];
  async upsert(s: Omit<PushSub, "createdAt" | "lastSeenAt" | "sentTimes"> & Partial<Pick<PushSub, "sentTimes">>, now: number) {
    const cur = this.subs.get(s.endpoint);
    this.subs.set(s.endpoint, { ...s, createdAt: cur?.createdAt ?? now, lastSeenAt: now, sentTimes: s.sentTimes ?? cur?.sentTimes ?? [] });
  }
  async get(endpoint: string) {
    return this.subs.get(endpoint) ?? null;
  }
  async remove(endpoint: string) {
    this.subs.delete(endpoint);
  }
  async forTopics(stationId: string | null, lineId: string | null) {
    return [...this.subs.values()].filter((s) => (stationId && s.stations.includes(stationId)) || (lineId && s.lines.includes(lineId)));
  }
  async recordSent(endpoint: string, at: number) {
    const s = this.subs.get(endpoint);
    if (s) s.sentTimes = [...s.sentTimes.filter((t) => at - t < HOUR), at];
  }
  async countNewFromIp(ip: string, sinceMs: number) {
    return this.ipLog.filter((x) => x.ip === ip && x.at >= sinceMs).length;
  }
  async logNewFromIp(ip: string, at: number) {
    this.ipLog.push({ ip, at });
  }
  async deleteStale(beforeMs: number) {
    let n = 0;
    for (const [k, s] of this.subs)
      if (s.lastSeenAt < beforeMs) {
        this.subs.delete(k);
        n++;
      }
    return n;
  }
  async all() {
    return [...this.subs.values()];
  }
}
