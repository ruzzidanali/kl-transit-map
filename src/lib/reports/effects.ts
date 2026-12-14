import { klSeconds } from "@/lib/network";
import { activeMinutes, isActive, type Report } from "./status";

/** A change the planner applies while the report is live. `until` is KL seconds of the day. */
export type Effect = { stationId: string; lineId: string | null; kind: "delay" | "block"; until: number };

/** Only confirmed reports at a station change trips: "delayed" adds time, "closed" blocks. */
export function effectsFrom(reports: Report[], now: Date): Effect[] {
  const out: Effect[] = [];
  for (const r of reports) {
    if (r.status !== "confirmed" || !r.stationId || !isActive(r, now.getTime())) continue;
    if (r.kind !== "delayed" && r.kind !== "closed") continue;
    const end = new Date(r.lastSeenAt + activeMinutes(r) * 60_000);
    out.push({ stationId: r.stationId, lineId: r.lineId, kind: r.kind === "closed" ? "block" : "delay", until: klSeconds(end) });
  }
  return out;
}
