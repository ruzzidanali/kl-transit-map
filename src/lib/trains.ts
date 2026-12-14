import { klSeconds, serviceDay, type Network } from "./network";
import { nextDeparture, terminusDepartures } from "./schedule";

/**
 * Where every train is at a moment, worked out from the timetable (there are no live positions for
 * Rapid KL rail): a train is between stop `from` and stop `to` (equal while it stands at a station),
 * `t` of the way along.
 */
export type TrainPos = { lineId: string; dir: 0 | 1; from: number; to: number; t: number; start: number };

export function trainsAt(net: Network, when: Date): TrainPos[] {
  const now = klSeconds(when);
  const day = serviceDay(when);
  const out: TrainPos[] = [];
  for (const line of net.lines) {
    line.dirs.forEach((dir, d) => {
      const last = dir.arrive[dir.arrive.length - 1];
      for (const start of terminusDepartures(dir, day)) {
        if (start > now) break;
        const tau = now - start;
        if (tau > last) continue;
        // Find the stop it's at or the stretch it's on.
        for (let i = 0; i < dir.stops.length; i++) {
          if (tau <= dir.depart[i]) {
            if (tau >= dir.arrive[i]) out.push({ lineId: line.id, dir: d as 0 | 1, from: i, to: i, t: 0, start });
            else {
              const a = dir.depart[i - 1];
              out.push({ lineId: line.id, dir: d as 0 | 1, from: i - 1, to: i, t: (tau - a) / (dir.arrive[i] - a), start });
            }
            break;
          }
          if (i === dir.stops.length - 1) out.push({ lineId: line.id, dir: d as 0 | 1, from: i, to: i, t: 0, start });
        }
      }
    });
  }
  return out;
}

export type Departure = { lineId: string; dir: 0 | 1; towards: string; inSec: number };

/** The next `n` trains leaving a station, across all its lines and directions. */
export function nextDepartures(net: Network, stationId: string, when: Date, n = 4): Departure[] {
  const now = klSeconds(when);
  const day = serviceDay(when);
  const station = net.stations.find((s) => s.id === stationId);
  if (!station) return [];
  const out: Departure[] = [];
  for (const p of station.platforms) {
    const line = net.lines.find((l) => l.id === p.lineId)!;
    line.dirs.forEach((dir, d) => {
      const i = dir.stops.indexOf(p.stopId);
      if (i < 0 || i === dir.stops.length - 1) return; // trains end here in this direction
      let t = now;
      for (let k = 0; k < n; k++) {
        const nx = nextDeparture(dir, day, i, t);
        if (!nx) break;
        out.push({ lineId: line.id, dir: d as 0 | 1, towards: dir.towards, inSec: nx.at - now });
        t = nx.at + 1;
      }
    });
  }
  return out.sort((a, b) => a.inSec - b.inSec).slice(0, n * 2);
}
