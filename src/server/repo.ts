import type { Report, Vote } from "@/lib/reports/status";

/** Storage for reports. Device and IP values arriving here are already hashed. */
export interface ReportsRepo {
  findActiveDuplicate(stationId: string, lineId: string | null, kind: Report["kind"], sinceMs: number): Promise<Report | null>;
  insertReport(r: Omit<Report, "id">, device: string, ip: string): Promise<string>;
  /** Records a rider adding to an existing report (counts toward their limits; not the reporter). */
  logContribution(id: string, stationId: string, device: string, ip: string, at: number): Promise<void>;
  reporterOf(id: string): Promise<{ device: string; ip: string } | null>;
  addVote(id: string, device: string, vote: Vote["vote"], at: number, ip: string): Promise<void>;
  countVotes(q: { ip: string; reportId?: string; sinceMs: number }): Promise<number>;
  votesOf(id: string): Promise<Vote[]>;
  getReport(id: string): Promise<Report | null>;
  updateComputed(id: string, fields: Pick<Report, "status" | "stillCount" | "clearedCount" | "flagCount" | "lastSeenAt"> & { note?: null }): Promise<void>;
  countReports(q: { device?: string; ip?: string; stationId?: string; sinceMs: number }): Promise<number>;
  deleteOlderThan(ms: number): Promise<number>;
  /** Reports since `sinceMs`, hidden ones included, each with how many share its reporter's network. */
  listForAdmin(sinceMs: number): Promise<(Report & { networkCount: number })[]>;
  /** hide: sticky (moderated) and the note wiped; unhide: back to the normal rules; delete: gone. */
  moderate(id: string, action: "hide" | "unhide" | "delete"): Promise<void>;
  /** Reports (last 24 h) whose reporter shares this report's network. */
  networkReports(id: string, sinceMs: number): Promise<string[]>;
  countLoginFailures(ipHash: string, sinceMs: number): Promise<number>;
  logLoginFailure(ipHash: string, at: number): Promise<void>;
  /** Forget failed sign-ins older than a day (privacy: hashed addresses aren't kept). Returns rows removed. */
  trimLoginFailures(now: number): Promise<number>;
  /** Marks the report as pushed; true only for the first call (so each report is pushed once). */
  markPushed(id: string, at: number): Promise<boolean>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
}
