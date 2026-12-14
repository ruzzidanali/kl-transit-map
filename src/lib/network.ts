import { gtfsSeconds, type Feed } from "./gtfs/parse";

/**
 * The rail network as the app uses it: lines with their stops and timings in each direction,
 * stations (platforms of the same name merged into one interchange), and the walking links
 * between differently named stations.
 */

export type ServiceDay = "MonFri" | "Sat" | "Sun";
export const SERVICE_DAYS: ServiceDay[] = ["MonFri", "Sat", "Sun"];

/** A stretch of the day with one service frequency. Seconds since midnight. */
export type Band = { from: number; to: number; headway: number };

export type Direction = {
  /** Platform (stop) ids in travel order. */
  stops: string[];
  /** Seconds after leaving the first stop at which a train arrives at / leaves each stop. */
  arrive: number[];
  depart: number[];
  /** Name of the last station, for "towards …". */
  towards: string;
  bands: Record<ServiceDay, Band[]>;
};

export type Line = { id: string; short: string; name: string; color: string; kind: string; dirs: [Direction, Direction] };
export type Platform = { lineId: string; stopId: string };
export type Station = { id: string; name: string; platforms: Platform[]; lat: number; lon: number; search: string; /** Every platform is marked accessible (isOKU) in the feed. */ stepFree: boolean };
/** Walking link between two differently named stations. */
export type Walk = { a: string; b: string; seconds: number };
export type Network = { lines: Line[]; stations: Station[]; walks: Walk[]; stationOf: Record<string, string> };

/** Transfer walk inside an interchange; longer between the KL Sentral platforms. */
export const TRANSFER_SEC = 240;
export const LONG_TRANSFER_SEC = 480;
const LONG_TRANSFERS = [{ station: "kl-sentral", lines: ["KJ", "MR"] }];

/** Differently named stations linked on foot (by display name). */
const WALK_LINKS: [string, string][] = [
  ["KL Sentral", "Muzium Negara"],
  ["Bukit Nanas", "Dang Wangi"],
  ["Merdeka", "Plaza Rakyat"],
  ["Persiaran KLCC", "KLCC"],
];

const ACRONYMS = new Set(["KL", "KLCC", "PWTC", "USJ", "SS", "UPM", "IOI", "BK5", "BRT", "LRT", "MRT", "SA"]);
/** Sponsor names after " - " are dropped from the display name (they stay searchable). */
const KEEP_SUFFIX = new Set(["SA SENTRAL"]);

/** "BANDARAYA - UOB" → "Bandaraya"; "DATO' KERAMAT" → "Dato' Keramat"; "UITM SHAH ALAM" → "UiTM Shah Alam". */
export function displayName(raw: string): string {
  let name = raw.trim();
  const dash = name.indexOf(" - ");
  if (dash > 0 && !KEEP_SUFFIX.has(name.slice(dash + 3).toUpperCase())) name = name.slice(0, dash);
  if (/[a-z]/.test(name)) return name; // already mixed case (e.g. "SunU-Monash")
  return name
    .split(/(\s+|-)/)
    .map((w) => {
      if (/^\s+$|^-$/.test(w)) return w;
      if (ACRONYMS.has(w)) return w;
      if (w === "UITM") return "UiTM";
      if (/^\d/.test(w)) return w;
      return w.charAt(0) + w.slice(1).toLowerCase();
    })
    .join("");
}

/** Key that ignores case, spaces and punctuation: "USJ 7" and "USJ7" are the same station. */
export const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function serviceDay(date: Date): ServiceDay {
  // Day of week in Kuala Lumpur (UTC+8).
  const dow = new Date(date.getTime() + 8 * 3600_000).getUTCDay();
  return dow === 0 ? "Sun" : dow === 6 ? "Sat" : "MonFri";
}

/** Seconds since midnight in Kuala Lumpur. */
export const klSeconds = (date: Date) => ((((date.getTime() / 1000 + 8 * 3600) % 86400) + 86400) % 86400);

export function buildNetwork(feed: Feed): Network {
  const tripsById = new Map(feed.trips.map((t) => [t.trip_id, t]));
  const times = new Map<string, Feed["stopTimes"]>();
  for (const st of feed.stopTimes) {
    const list = times.get(st.trip_id) ?? [];
    list.push(st);
    times.set(st.trip_id, list);
  }
  const freqs = new Map<string, Band[]>();
  for (const f of feed.frequencies) {
    const list = freqs.get(f.trip_id) ?? [];
    list.push({ from: gtfsSeconds(f.start_time), to: gtfsSeconds(f.end_time), headway: Number(f.headway_secs) });
    freqs.set(f.trip_id, list);
  }
  const stopName = new Map(feed.stops.map((s) => [s.stop_id, s.stop_name]));

  const lines: Line[] = feed.routes.map((r) => {
    const trips = feed.trips.filter((t) => t.route_id === r.route_id);
    const dir = (d: "0" | "1"): Direction => {
      const base = trips.find((t) => t.direction_id === d && t.service_id === "MonFri") ?? trips.find((t) => t.direction_id === d);
      if (!base) throw new Error(`Line ${r.route_id} has no trips in direction ${d}`);
      const rows = [...(times.get(base.trip_id) ?? [])].sort((a, b) => Number(a.stop_sequence) - Number(b.stop_sequence));
      const t0 = gtfsSeconds(rows[0].departure_time);
      const bands = {} as Record<ServiceDay, Band[]>;
      for (const day of SERVICE_DAYS) {
        const trip = trips.find((t) => t.direction_id === d && t.service_id === day);
        bands[day] = (trip ? freqs.get(trip.trip_id) ?? [] : []).sort((a, b) => a.from - b.from);
      }
      return {
        stops: rows.map((x) => x.stop_id),
        arrive: rows.map((x) => gtfsSeconds(x.arrival_time) - t0),
        depart: rows.map((x) => gtfsSeconds(x.departure_time) - t0),
        towards: displayName(stopName.get(rows[rows.length - 1].stop_id) ?? ""),
        bands,
      };
    };
    return { id: r.route_id, short: r.route_short_name, name: r.route_long_name, color: `#${r.route_color.toUpperCase()}`, kind: (r as { category?: string }).category ?? "", dirs: [dir("0"), dir("1")] };
  });

  // Stations: platforms whose names match (ignoring sponsors, case and spacing) are one interchange.
  // stops.txt's route_id is not always the line's id (Kajang line stops say "MRT"), so take it from the timetable.
  const lineOfStop = new Map<string, string>();
  for (const l of lines) for (const d of l.dirs) for (const stop of d.stops) lineOfStop.set(stop, l.id);
  const byKey = new Map<string, Station>();
  const stationOf: Record<string, string> = {};
  for (const s of feed.stops) {
    const lineId = lineOfStop.get(s.stop_id);
    if (!lineId) continue; // a stop no train serves
    const oku = String((s as { isOKU?: string }).isOKU ?? "").toLowerCase() === "true";
    const name = displayName(s.stop_name);
    const key = normalise(name);
    let st = byKey.get(key);
    if (!st) {
      st = { id: slug(name), name, platforms: [], lat: Number(s.stop_lat), lon: Number(s.stop_lon), search: "", stepFree: true };
      byKey.set(key, st);
    }
    st.platforms.push({ lineId, stopId: s.stop_id });
    st.stepFree &&= oku;
    st.search += ` ${normalise(s.stop_name)} ${normalise(name)} ${normalise((s as { search?: string }).search ?? "")}`;
    stationOf[s.stop_id] = st.id;
  }
  const stations = [...byKey.values()];
  const find = (name: string) => byKey.get(normalise(name));
  const walks: Walk[] = WALK_LINKS.flatMap(([a, b]) => {
    const sa = find(a);
    const sb = find(b);
    return sa && sb ? [{ a: sa.id, b: sb.id, seconds: LONG_TRANSFER_SEC }] : [];
  });
  return { lines, stations, walks, stationOf };
}

/** Seconds to change between two lines inside one station. */
export function transferSeconds(stationId: string, fromLine: string, toLine: string): number {
  const long = LONG_TRANSFERS.some((t) => t.station === stationId && t.lines.includes(fromLine) && t.lines.includes(toLine));
  return long ? LONG_TRANSFER_SEC : TRANSFER_SEC;
}

/** Stations whose name (or sponsor name) contains the query, best matches first. */
export function searchStations(net: Network, query: string): Station[] {
  const q = normalise(query);
  if (!q) return [];
  return net.stations
    .map((s) => {
      const n = normalise(s.name);
      // "sentral" or "bukit bin" match from the start of any word in the name.
      const lower = s.name.toLowerCase();
      const word = [...lower.matchAll(/[a-z0-9]+/g)].some((m) => normalise(lower.slice(m.index)).startsWith(q));
      const rank = n === q ? 0 : n.startsWith(q) ? 1 : word ? 2 : s.search.includes(q) ? 3 : -1;
      return { s, rank };
    })
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.s.name.length - b.s.name.length || a.s.name.localeCompare(b.s.name))
    .map((x) => x.s);
}

/** The headway at a moment on a service day, or null when the line isn't running. */
export function headwayAt(dir: Direction, day: ServiceDay, sec: number): number | null {
  const band = dir.bands[day].find((b) => sec >= b.from && sec < b.to);
  return band ? band.headway : null;
}
