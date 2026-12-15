import { ACTIVE_MIN, CONFIRM_WINDOW_MIN, FLAGS_TO_HIDE, OFFICIAL_ACTIVE_MIN, type REPORT_KINDS } from "./rules";

export type ReportKind = (typeof REPORT_KINDS)[number];
export type ReportStatus = "unconfirmed" | "confirmed" | "cleared" | "hidden";
/** What every phone sees. Times are epoch ms. Who reported or voted never appears here. */
export type Report = {
  id: string;
  stationId: string | null;
  lineId: string | null;
  kind: ReportKind;
  note: string | null;
  source: "rider" | "official";
  sourceUrl: string | null;
  createdAt: number;
  lastSeenAt: number;
  status: ReportStatus;
  stillCount: number;
  clearedCount: number;
  flagCount: number;
  /** Hidden by the moderator: stays hidden whatever riders vote. */
  moderated?: boolean;
  /** When push alerts went out for it (server-side bookkeeping). */
  pushedAt?: number | null;
};
/** `ip` is the hashed network address the vote came from (server-side only). */
export type Vote = { device: string; vote: "still" | "cleared" | "flag"; at: number; ip?: string };

const MIN = 60_000;
/** One current vote per phone: its latest Still there or Cleared replaces the other. Flags stay as they are. */
export function currentVotes(votes: Vote[]): Vote[] {
  const latest = new Map<string, Vote>();
  for (const v of votes) {
    if (v.vote === "flag") continue;
    const cur = latest.get(v.device);
    if (!cur || v.at >= cur.at) latest.set(v.device, v);
  }
  return votes.filter((v) => v.vote === "flag" || latest.get(v.device) === v);
}

/** What this phone currently says about a report (Still there / Cleared), if anything. */
export function currentChoiceOf(votes: Vote[], device: string): "still" | "cleared" | null {
  const mine = currentVotes(votes).find((v) => v.device === device && v.vote !== "flag");
  return mine ? (mine.vote as "still" | "cleared") : null;
}

const distinct = (votes: Vote[], kind: Vote["vote"]) => new Set(votes.filter((v) => v.vote === kind).map((v) => v.device));

/** The Waze-style rules: confirm with a second rider, clear with two (or the reporter), hide after enough flags. */
export function computeStatus(
  r: { source: "rider" | "official"; reporter: string; reporterIp?: string; createdAt: number; votes: Vote[]; moderated?: boolean },
  now: number,
): Pick<Report, "status" | "stillCount" | "clearedCount" | "flagCount" | "lastSeenAt"> {
  r = { ...r, votes: currentVotes(r.votes) };
  const stills = r.votes.filter((v) => v.vote === "still");
  const lastSeenAt = Math.max(r.createdAt, ...stills.map((v) => v.at));
  const flags = distinct(r.votes, "flag");
  const recent = r.votes.filter((v) => now - v.at <= CONFIRM_WINDOW_MIN * MIN);
  // A Still there from the reporter's own device or network doesn't count as a second rider.
  const still = distinct(recent.filter((v) => !(r.reporterIp && v.ip === r.reporterIp)), "still");
  still.delete(r.reporter);
  const cleared = distinct(recent, "cleared");
  const counts = { stillCount: distinct(r.votes, "still").size, clearedCount: distinct(r.votes, "cleared").size, flagCount: flags.size, lastSeenAt };

  if (r.moderated || flags.size >= FLAGS_TO_HIDE) return { status: "hidden", ...counts };
  if (r.source === "official") return { status: "confirmed", ...counts };
  if ((cleared.size >= 2 || cleared.has(r.reporter)) && cleared.size >= still.size) return { status: "cleared", ...counts };
  if (still.size >= 1) return { status: "confirmed", ...counts };
  return { status: "unconfirmed", ...counts };
}

export const activeMinutes = (r: Pick<Report, "source">) => (r.source === "official" ? OFFICIAL_ACTIVE_MIN : ACTIVE_MIN);

/** Shown and counted: not cleared or hidden, and seen recently enough. */
export function isActive(r: Report, now: number): boolean {
  if (r.status === "cleared" || r.status === "hidden") return false;
  return now - r.lastSeenAt <= activeMinutes(r) * MIN;
}
