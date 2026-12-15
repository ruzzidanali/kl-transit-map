import { isActive, type Report } from "./status";

export type AlertContext = { tripStations: string[]; tripLines: string[]; following: { stations: string[]; lines: string[] }; openStation: string | null };

/** New, live reports that touch what this rider cares about right now. */
export function alertsFor(reports: Report[], seen: Set<string>, ctx: AlertContext, now: number): Report[] {
  const stations = new Set([...ctx.tripStations, ...ctx.following.stations, ...(ctx.openStation ? [ctx.openStation] : [])]);
  const lines = new Set([...ctx.tripLines, ...ctx.following.lines]);
  return reports.filter((r) => {
    if (seen.has(r.id) || !isActive(r, now)) return false;
    if (r.stationId) return stations.has(r.stationId) || (!!r.lineId && ctx.following.lines.includes(r.lineId));
    return !!r.lineId && lines.has(r.lineId);
  });
}

/** Banners showing now, kept in step with the live reports: gone once cleared, hidden or expired; counts refreshed. */
export function liveBanners(banners: Report[], activeReports: Report[]): Report[] {
  const byId = new Map(activeReports.map((r) => [r.id, r]));
  return banners.filter((b) => byId.has(b.id)).map((b) => byId.get(b.id)!);
}
