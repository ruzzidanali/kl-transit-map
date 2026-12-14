import type { Layout } from "@/data/layout";
import { lengths, offsetPolyline, pointAt, subPath, type P } from "./geometry";
import type { Network } from "./network";
import type { Trip } from "./route";
import type { TrainPos } from "./trains";

/** Pixels per grid unit on the map. */
export const SCALE = 40;
/** Lines that share track are drawn side by side, this far either side of the centre (px). */
export const SIDE_BY_SIDE: Record<string, number> = { AG: -3.4, PH: 3.4 };

export type LineGeo = { id: string; color: string; pts: P[]; cum: number[]; frac: Record<string, number> };
export type MapGeo = { lines: LineGeo[]; byId: Record<string, LineGeo>; stations: Record<string, P>; bounds: { x: number; y: number; w: number; h: number } };

export function mapGeometry(net: Network, layout: Layout): MapGeo {
  const stations: Record<string, P> = {};
  for (const [id, p] of Object.entries(layout.stations)) stations[id] = { x: p.x * SCALE, y: p.y * SCALE };
  const lines = net.lines.map((line) => {
    const raw = layout.paths[line.id].map((p) => ({ x: p.x * SCALE, y: p.y * SCALE }));
    const pts = offsetPolyline(raw, SIDE_BY_SIDE[line.id] ?? 0);
    const frac: Record<string, number> = {};
    line.dirs[0].stops.forEach((stop, i) => (frac[net.stationOf[stop]] = layout.stopAt[line.id][i]));
    return { id: line.id, color: line.color, pts, cum: lengths(pts), frac };
  });
  const xs = Object.values(stations).map((p) => p.x);
  const ys = Object.values(stations).map((p) => p.y);
  const pad = SCALE * 2.5;
  const bounds = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
  return { lines, byId: Object.fromEntries(lines.map((l) => [l.id, l])), stations, bounds };
}

/** Where a simulated train is drawn. */
export function trainPoint(geo: MapGeo, net: Network, t: TrainPos): P {
  const g = geo.byId[t.lineId];
  const dir = net.lines.find((l) => l.id === t.lineId)!.dirs[t.dir];
  const f0 = g.frac[net.stationOf[dir.stops[t.from]]];
  const f1 = g.frac[net.stationOf[dir.stops[t.to]]];
  return pointAt(g.pts, g.cum, f0 + (f1 - f0) * t.t);
}

export type RoutePiece = { kind: "ride"; color: string; lineId: string; pts: P[] } | { kind: "walk"; pts: P[] };

/** The trip as pieces to draw in order: each ride along its line, each walk as a short dashed hop. */
export function routePieces(geo: MapGeo, net: Network, trip: Trip): RoutePiece[] {
  const out: RoutePiece[] = [];
  const walk = (after: number) => {
    for (const w of trip.walks) if (w.after === after && w.from !== w.to) out.push({ kind: "walk", pts: [geo.stations[w.from], geo.stations[w.to]] });
  };
  walk(-1);
  trip.legs.forEach((leg, i) => {
    const g = geo.byId[leg.lineId];
    const a = leg.stations[0];
    const b = leg.stations[leg.stations.length - 1];
    out.push({ kind: "ride", color: g.color, lineId: leg.lineId, pts: subPath(g.pts, g.cum, g.frac[a], g.frac[b]) });
    walk(i);
  });
  return out;
}

/** The box around a set of points, padded, for fitting the view to a trip. */
export function boxAround(pts: P[], pad = SCALE * 1.5) {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
}

export const fmtClock = (sec: number) => {
  const s = ((Math.round(sec) % 86400) + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};
export const fmtMins = (sec: number) => (sec < 60 ? "<1 min" : `${Math.round(sec / 60)} min`);
