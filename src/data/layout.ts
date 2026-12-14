import type { Network } from "@/lib/network";

/**
 * The hand-made schematic. Grid units (1 = one station spacing in the centre), x east, y south.
 * Every interchange and every bend is pinned here; the stations in between are spaced evenly
 * along the line. Every segment runs at 0°, 45° or 90°.
 */

export type Pt = { x: number; y: number };

/** Pinned stations (display names). Masjid Jamek is the centre of the map. */
export const PINS: Record<string, [number, number]> = {
  "Masjid Jamek": [0, 0],
  "Pasar Seni": [-1, 1],
  "KL Sentral": [-2, 2],
  "Muzium Negara": [-2, 1],
  Merdeka: [0, 1],
  "Plaza Rakyat": [1, 0],
  "Hang Tuah": [2, 1],
  Pudu: [3, 2],
  "Chan Sow Lin": [4, 3],
  Maluri: [6, 3],
  "Bukit Bintang": [2, 0],
  "Bukit Nanas": [2, -1],
  "Tun Razak Exchange": [4, 1],
  "Dang Wangi": [1, -1],
  "Kampung Baru": [2, -2],
  KLCC: [3, -2],
  "Ampang Park": [4, -2],
  Bandaraya: [0, -1],
  "Sultan Ismail": [0, -2],
  PWTC: [0, -3],
  Titiwangsa: [0, -4],
  Sentul: [0, -5],
  "Sentul Timur": [0, -6],
  "Sungai Besi": [4, 8],
  "Putra Heights": [-13, 13],
  "USJ 7": [-13, 8],
  "Bandar Utama": [-8, 1],
  "Kwasa Damansara": [-16, -2],
  Ampang: [11, -2],
  Gombak: [8, -8],
  Kajang: [8, 15],
  "Putrajaya Sentral": [4, 18],
  "Sunway-Setia Jaya": [-7, 8],
  "Johan Setia": [-22, 10],
};

/** Each line from its first stop to its last (GTFS direction 0): pinned stations and bends. */
export const ROUTES: Record<string, (string | [number, number])[]> = {
  AG: ["Ampang", "Maluri", "Chan Sow Lin", "Pudu", "Hang Tuah", "Plaza Rakyat", "Masjid Jamek", "Bandaraya", "Sultan Ismail", "PWTC", "Titiwangsa", "Sentul", "Sentul Timur"],
  PH: ["Putra Heights", [-1, 13], "Sungai Besi", "Chan Sow Lin", "Pudu", "Hang Tuah", "Plaza Rakyat", "Masjid Jamek", "Bandaraya", "Sultan Ismail", "PWTC", "Titiwangsa", "Sentul", "Sentul Timur"],
  KJ: ["Putra Heights", "USJ 7", [-13, 4], [-4, 4], "KL Sentral", "Pasar Seni", "Masjid Jamek", "Dang Wangi", "Kampung Baru", "KLCC", "Ampang Park", [7, -2], [8, -3], "Gombak"],
  KGL: ["Kwasa Damansara", [-13, 1], "Bandar Utama", "Muzium Negara", "Pasar Seni", "Merdeka", [1, 1], "Bukit Bintang", [3, 0], "Tun Razak Exchange", "Maluri", [6, 7], [8, 9], "Kajang"],
  PYL: ["Kwasa Damansara", [-14, -4], "Titiwangsa", [2, -4], "Ampang Park", "Tun Razak Exchange", "Chan Sow Lin", [3, 4], [3, 7], "Sungai Besi", "Putrajaya Sentral"],
  MR: ["KL Sentral", [1, 2], "Hang Tuah", "Bukit Bintang", "Bukit Nanas", [1, -2], [1, -3], "Titiwangsa"],
  BRT: ["Sunway-Setia Jaya", "USJ 7"],
  SA: ["Bandar Utama", [-9, 2], [-22, 2], "Johan Setia"],
};

export type Layout = {
  /** Station id → position. */
  stations: Record<string, Pt>;
  /** Line id → the line's drawn path (stations and bends), first stop to last. */
  paths: Record<string, Pt[]>;
  /** Line id → where each of its stops sits along its path (0..1), in direction-0 order. */
  stopAt: Record<string, number[]>;
};

const len = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** Point at distance d along a polyline. */
function along(path: Pt[], d: number): Pt {
  let left = d;
  for (let i = 1; i < path.length; i++) {
    const l = len(path[i - 1], path[i]);
    if (left <= l || i === path.length - 1) {
      const t = l === 0 ? 0 : Math.min(1, left / l);
      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, y: path[i - 1].y + (path[i].y - path[i - 1].y) * t };
    }
    left -= l;
  }
  return path[path.length - 1];
}

export function layoutFor(net: Network): Layout {
  const byName = new Map(net.stations.map((s) => [s.name, s]));
  const stations: Record<string, Pt> = {};
  const paths: Record<string, Pt[]> = {};
  const stopAt: Record<string, number[]> = {};
  for (const [name, [x, y]] of Object.entries(PINS)) {
    const s = byName.get(name);
    if (!s) throw new Error(`Layout pins a station the network doesn't have: ${name}`);
    stations[s.id] = { x, y };
  }

  for (const line of net.lines) {
    const route = ROUTES[line.id];
    if (!route) throw new Error(`No schematic route for line ${line.id}`);
    const stops = line.dirs[0].stops.map((id) => net.stationOf[id]);
    const path: Pt[] = route.map((r) => (typeof r === "string" ? stations[byName.get(r)!.id] : { x: r[0], y: r[1] }));
    paths[line.id] = path;

    // Walk the stops in order; between two pinned stations, space the others evenly along the path.
    const pinnedIdx = route.map((r, i) => (typeof r === "string" ? i : -1)).filter((i) => i >= 0);
    const pinnedStops = pinnedIdx.map((i) => byName.get(route[i] as string)!.id);
    const stopPos: number[] = new Array(stops.length).fill(-1);
    let k = 0;
    stops.forEach((sid, i) => {
      if (sid === pinnedStops[k]) {
        stopPos[i] = k;
        k++;
      }
    });
    if (k !== pinnedStops.length) throw new Error(`Line ${line.id}: pinned stations are not all on the line in order`);
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + len(path[i - 1], path[i]));
    const total = cum[cum.length - 1];
    const dist = new Array(stops.length).fill(0);
    for (let p = 0; p < pinnedStops.length - 1; p++) {
      const i0 = stopPos.indexOf(p);
      const i1 = stopPos.indexOf(p + 1);
      const d0 = cum[pinnedIdx[p]];
      const d1 = cum[pinnedIdx[p + 1]];
      for (let i = i0; i <= i1; i++) {
        dist[i] = d0 + ((d1 - d0) * (i - i0)) / Math.max(1, i1 - i0);
        if (i > i0 && i < i1) {
          const pt = along(path, dist[i]);
          stations[stops[i]] ??= pt;
        }
      }
    }
    stopAt[line.id] = dist.map((d) => d / total);
  }
  for (const s of net.stations) if (!stations[s.id]) throw new Error(`Station ${s.name} has no place on the map`);
  return { stations, paths, stopAt };
}
