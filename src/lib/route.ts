import { nextDeparture } from "./schedule";
import { klSeconds, serviceDay, transferSeconds, type Network } from "./network";
import { effectsFrom, type Effect } from "./reports/effects";
import { DELAY_MIN } from "./reports/rules";
import { activeMinutes, isActive, type Report } from "./reports/status";

/**
 * Fastest trip between two stations, leaving at a given moment: a time-dependent Dijkstra over
 * platforms and trains, using the exact departures from `schedule`.
 */

export type Leg = {
  lineId: string;
  dir: 0 | 1;
  /** Stations from boarding to alighting, inclusive. */
  stations: string[];
  /** Stop indices on the direction (for drawing the route along the line). */
  fromIdx: number;
  toIdx: number;
  towards: string;
  /** Seconds since midnight (KL). */
  depart: number;
  arrive: number;
  /** Waiting on the platform before this train. */
  waitSec: number;
};
/** A walk or a change of platform. `after` is the index of the leg it follows (-1: before the first train). */
export type Walk = { from: string; to: string; seconds: number; after: number };
export type Trip = { legs: Leg[]; walks: Walk[]; start: number; arrive: number; minutes: number };

/**
 * Riders prefer fewer changes: each extra train you board counts as this many extra seconds when
 * choosing a route (the times shown are still the real ones).
 */
export const CHANGE_PENALTY = 300;

type Node = string; // "p:<stopId>" on the platform, "t:<line>:<dir>:<idx>" on a train at stop idx
type Edge = { to: Node; cost: (t: number) => number | null; kind: "board" | "ride" | "alight" | "walk" };

function graph(net: Network) {
  const edges = new Map<Node, Edge[]>();
  const add = (from: Node, e: Edge) => {
    const list = edges.get(from) ?? [];
    list.push(e);
    edges.set(from, list);
  };
  return { edges, add };
}

/** While a live report applies (edge time ≤ until): blocks stop boarding at, or riding into, that station on that line. */
function effectAt(effects: Effect[], stationId: string, lineId: string, t: number, kind: Effect["kind"]) {
  return effects.some((e) => e.kind === kind && e.stationId === stationId && (e.lineId === null || e.lineId === lineId) && t <= e.until);
}

export function planTrip(net: Network, fromStation: string, toStation: string, when: Date, effects: Effect[] = []): Trip | null {
  const start = klSeconds(when);
  if (fromStation === toStation) return { legs: [], walks: [], start, arrive: start, minutes: 0 };
  const day = serviceDay(when);
  const { edges, add } = graph(net);
  const stationPlatforms = new Map(net.stations.map((s) => [s.id, s.platforms]));

  for (const line of net.lines) {
    line.dirs.forEach((dir, d) => {
      dir.stops.forEach((stop, i) => {
        const train = `t:${line.id}:${d}:${i}`;
        // Board: wait for the next train here.
        add(`p:${stop}`, {
          to: train,
          kind: "board",
          cost: (t) => {
            if (effects.length && effectAt(effects, net.stationOf[stop], line.id, t, "block")) return null;
            const nx = nextDeparture(dir, day, i, t);
            return nx ? nx.at - t : null;
          },
        });
        if (i + 1 < dir.stops.length) {
          const next = net.stationOf[dir.stops[i + 1]];
          add(train, {
            to: `t:${line.id}:${d}:${i + 1}`,
            kind: "ride",
            cost: (t) => {
              if (!effects.length) return dir.depart[i + 1] - dir.depart[i];
              if (effectAt(effects, next, line.id, t, "block")) return null;
              return dir.depart[i + 1] - dir.depart[i] + (effectAt(effects, next, line.id, t, "delay") ? DELAY_MIN * 60 : 0);
            },
          });
        }
        // A train node's time is when it leaves stop i, so stepping off costs nothing more.
        add(train, { to: `p:${stop}`, kind: "alight", cost: () => 0 });
      });
    });
  }
  // Change platforms inside a station, and walk between linked stations.
  for (const s of net.stations) {
    for (const a of s.platforms) for (const b of s.platforms) if (a.stopId !== b.stopId) add(`p:${a.stopId}`, { to: `p:${b.stopId}`, kind: "walk", cost: () => transferSeconds(s.id, a.lineId, b.lineId) });
  }
  for (const w of net.walks) {
    for (const [x, y] of [[w.a, w.b], [w.b, w.a]] as const) {
      for (const a of stationPlatforms.get(x) ?? []) for (const b of stationPlatforms.get(y) ?? []) add(`p:${a.stopId}`, { to: `p:${b.stopId}`, kind: "walk", cost: () => w.seconds });
    }
  }

  // Dijkstra on arrival time (FIFO: leaving later never arrives earlier).
  /** Cost = time taken + a penalty per change; `when` = the actual clock time at the node. */
  const best = new Map<Node, number>();
  const when_ = new Map<Node, number>();
  const prev = new Map<Node, { from: Node; kind: Edge["kind"] }>();
  const heap: [number, Node][] = [];
  const push = (t: number, n: Node) => {
    heap.push([t, n]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  for (const p of stationPlatforms.get(fromStation) ?? []) {
    best.set(`p:${p.stopId}`, 0);
    when_.set(`p:${p.stopId}`, start);
    push(0, `p:${p.stopId}`);
  }
  const targets = new Set((stationPlatforms.get(toStation) ?? []).map((p) => `p:${p.stopId}`));
  let found: Node | null = null;
  const boarded = new Map<Node, number>();
  while (heap.length) {
    const [cost, n] = pop();
    if (cost > (best.get(n) ?? Infinity)) continue;
    if (targets.has(n)) {
      found = n;
      break;
    }
    const t = when_.get(n)!;
    for (const e of edges.get(n) ?? []) {
      const c = e.cost(t);
      if (c === null) continue;
      const boards = (boarded.get(n) ?? 0) + (e.kind === "board" ? 1 : 0);
      const nc = cost + c + (e.kind === "board" && boards > 1 ? CHANGE_PENALTY : 0);
      if (nc < (best.get(e.to) ?? Infinity)) {
        best.set(e.to, nc);
        when_.set(e.to, t + c);
        boarded.set(e.to, boards);
        prev.set(e.to, { from: n, kind: e.kind });
        push(nc, e.to);
      }
    }
  }
  if (!found) return null;

  // Walk back and group rides into legs.
  const path: Node[] = [found];
  while (prev.has(path[0])) path.unshift(prev.get(path[0])!.from);
  const legs: Leg[] = [];
  const walks: Walk[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const kind = prev.get(b)!.kind;
    if (kind === "board") {
      const [, lineId, d, idx] = b.split(":");
      const line = net.lines.find((l) => l.id === lineId)!;
      const dir = line.dirs[Number(d)];
      const boardAt = when_.get(b)!;
      legs.push({
        lineId,
        dir: Number(d) as 0 | 1,
        stations: [net.stationOf[dir.stops[Number(idx)]]],
        fromIdx: Number(idx),
        toIdx: Number(idx),
        towards: dir.towards,
        depart: boardAt,
        arrive: boardAt,
        waitSec: boardAt - when_.get(a)!,
      });
    } else if (kind === "ride") {
      const leg = legs[legs.length - 1];
      const idx = Number(b.split(":")[3]);
      const dir = net.lines.find((l) => l.id === leg.lineId)!.dirs[leg.dir];
      leg.toIdx = idx;
      leg.stations.push(net.stationOf[dir.stops[idx]]);
      // Node time is when the train leaves stop idx (delays included); arrival is that minus the dwell.
      leg.arrive = when_.get(b)! - (dir.depart[idx] - dir.arrive[idx]);
    } else if (kind === "walk") {
      const fa = net.stationOf[a.slice(2)];
      const fb = net.stationOf[b.slice(2)];
      walks.push({ from: fa, to: fb, seconds: when_.get(b)! - when_.get(a)!, after: legs.length - 1 });
    }
  }
  // Arrival is when the last train pulls in (or the last walk ends), not when it would leave again.
  const last = legs[legs.length - 1];
  const arrive = prev.get(found)!.kind === "walk" || !last ? when_.get(found)! : last.arrive;
  return { legs, walks, start, arrive, minutes: Math.round((arrive - start) / 60) };
}

export type TripNote = { reportId: string; stationId: string | null; lineId: string | null; kind: Report["kind"]; status: Report["status"]; later: boolean };

/** Live reports that touch this trip: its stations, or (line-wide posts) its lines. `later` = by the time you get there it may be over. */
export function tripNotes(trip: Trip, reports: Report[], now: Date): TripNote[] {
  const nowMs = now.getTime();
  const atStation = new Map<string, number>(); // station → KL seconds you are there
  for (const l of trip.legs) l.stations.forEach((s, i) => atStation.has(s) || atStation.set(s, i === 0 ? l.depart : l.arrive));
  for (const w of trip.walks) for (const s of [w.from, w.to]) if (!atStation.has(s)) atStation.set(s, trip.start);
  const lines = new Set(trip.legs.map((l) => l.lineId));
  const nowSec = klSeconds(now);
  const out: TripNote[] = [];
  for (const r of reports) {
    if (!isActive(r, nowMs)) continue;
    let at: number | undefined;
    if (r.stationId) {
      at = atStation.get(r.stationId);
      if (at === undefined) continue;
      if (r.lineId && !trip.legs.some((l) => l.lineId === r.lineId && l.stations.includes(r.stationId!))) continue;
    } else if (r.lineId && lines.has(r.lineId)) {
      at = trip.legs.find((l) => l.lineId === r.lineId)!.depart;
    } else continue;
    const endsIn = (r.lastSeenAt + activeMinutes(r) * 60_000 - nowMs) / 1000;
    out.push({ reportId: r.id, stationId: r.stationId, lineId: r.lineId, kind: r.kind, status: r.status, later: at - nowSec > endsIn });
  }
  return out;
}

/** A closure at your own start or end can't be routed around: plan without it and warn instead (spec §5). */
export function splitEndpointBlocks(all: Effect[], from: string, to: string): { effects: Effect[]; endpointBlocked: boolean } {
  const endpoint = (e: Effect) => e.kind === "block" && (e.stationId === from || e.stationId === to);
  return { effects: all.filter((e) => !endpoint(e)), endpointBlocked: all.some(endpoint) };
}

/** Plan around confirmed reports; if they leave no way through, give the normal trip and say so. */
export function planWithReports(net: Network, from: string, to: string, when: Date, reports: Report[], now: Date) {
  const { effects, endpointBlocked } = splitEndpointBlocks(effectsFrom(reports, now), from, to);
  let trip = planTrip(net, from, to, when, effects);
  let blockedFallback = trip !== null && endpointBlocked;
  if (!trip && effects.length) {
    trip = planTrip(net, from, to, when);
    blockedFallback = !!trip;
  }
  return { trip, notes: trip ? tripNotes(trip, reports, now) : [], blockedFallback };
}
