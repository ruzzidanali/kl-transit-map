import type { Network } from "../network";
import type { Trip } from "../route";

/**
 * "Ride with me": a planned trip turned into the steps a first-time rider follows, each with the time
 * (seconds since midnight, KL) it begins. Times come from the same timetable as the planner, so the
 * guide and the map agree.
 */

/** Walking from the rider's location to the first station (only for "From: my location"). */
/** `far`: more than 2.5 km away, so no walk is offered (drive or e-hailing); `minutes` is then 0. */
export type StartWalk = { stationId: string; minutes: number; far?: boolean; metres?: number };

export type RideStop = { stationId: string; time: number };

export type Step =
  | { kind: "walkTo"; stationId: string; minutes: number; far?: boolean; metres?: number; at: number }
  | { kind: "enter"; stationId: string; at: number }
  | { kind: "platform"; leg: number; lineId: string; towards: string; stationId: string; depart: number; at: number }
  | { kind: "ride"; leg: number; lineId: string; stops: RideStop[]; at: number; until: number }
  | { kind: "change"; fromLeg: number; stationId: string; toStationId: string; toLineId: string; seconds: number; at: number }
  | { kind: "exit"; stationId: string; at: number };

/** Time a rider needs between the gates and the platform. */
const GATE_SEC = 60;

export function buildSteps(net: Network, trip: Trip, start?: StartWalk, toStation?: string): Step[] {
  const steps: Step[] = [];
  // Steps never go back in time, so "where am I now" is always a single position.
  let last = -Infinity;
  const push = (s: Step) => {
    s.at = Math.max(s.at, last);
    last = s.at;
    steps.push(s);
  };

  if (start) {
    const walk: Step = { kind: "walkTo", stationId: start.stationId, minutes: start.minutes, at: trip.start - start.minutes * 60 };
    if (start.far) Object.assign(walk, { far: true, metres: start.metres });
    push(walk);
  }

  if (trip.legs.length === 0) {
    push({ kind: "exit", stationId: toStation ?? start?.stationId ?? "", at: trip.arrive });
    return steps;
  }

  const first = trip.legs[0];
  // A walk before the first train (e.g. to a differently named station next door).
  const before = trip.walks.filter((w) => w.after === -1);
  push({ kind: "enter", stationId: before[0]?.from ?? first.stations[0], at: first.depart - first.waitSec - GATE_SEC });
  for (const w of before) push({ kind: "change", fromLeg: -1, stationId: w.from, toStationId: w.to, toLineId: first.lineId, seconds: w.seconds, at: trip.start });

  trip.legs.forEach((leg, i) => {
    const line = net.lines.find((l) => l.id === leg.lineId);
    const dir = line?.dirs[leg.dir];
    // Each stop's time: this train's offset from its first stop, plus the timetable's running time.
    const base = dir ? leg.depart - dir.depart[leg.fromIdx] : leg.depart;
    const stops: RideStop[] = leg.stations.map((stationId, k) => {
      if (k === 0) return { stationId, time: leg.depart };
      if (k === leg.stations.length - 1) return { stationId, time: leg.arrive };
      return { stationId, time: dir ? base + dir.arrive[leg.fromIdx + k] : leg.depart };
    });

    push({ kind: "platform", leg: i, lineId: leg.lineId, towards: leg.towards, stationId: leg.stations[0], depart: leg.depart, at: leg.depart - leg.waitSec });
    push({ kind: "ride", leg: i, lineId: leg.lineId, stops, at: leg.depart, until: leg.arrive });

    const next = trip.legs[i + 1];
    if (!next) return;
    const walks = trip.walks.filter((w) => w.after === i);
    if (walks.length) {
      for (const w of walks) push({ kind: "change", fromLeg: i, stationId: w.from, toStationId: w.to, toLineId: next.lineId, seconds: w.seconds, at: leg.arrive });
    } else {
      const end = leg.stations[leg.stations.length - 1];
      push({ kind: "change", fromLeg: i, stationId: end, toStationId: next.stations[0], toLineId: next.lineId, seconds: Math.max(0, next.depart - next.waitSec - leg.arrive), at: leg.arrive });
    }
  });

  const lastLeg = trip.legs[trip.legs.length - 1];
  push({ kind: "exit", stationId: lastLeg.stations[lastLeg.stations.length - 1], at: trip.arrive });
  return steps;
}

/** Which step the rider is on at `nowSec`: the last one that has begun, clamped to the first and last. */
export function stepAt(steps: Step[], nowSec: number): number {
  let i = 0;
  for (let k = 0; k < steps.length; k++) if (steps[k].at <= nowSec) i = k;
  return i;
}

/** On a train: stops already passed, stops left, the next stop, and whether the next stop is where to get off. */
export function rideProgress(step: Extract<Step, { kind: "ride" }>, nowSec: number): { passed: number; left: number; next: string | null; alightSoon: boolean } {
  const total = step.stops.length - 1;
  let passed = 0;
  for (let k = 1; k <= total; k++) if (step.stops[k].time <= nowSec) passed = k;
  const left = total - passed;
  return { passed, left, next: step.stops[passed + 1]?.stationId ?? null, alightSoon: left === 1 };
}

/**
 * The guide's clock, in seconds on the trip's own day: a trip tomorrow morning reads as negative
 * tonight (so the guide waits on its first step), and a trip past midnight keeps counting past 86 400.
 * `startAt` is the real moment the trip starts; `startSec` is the same moment as the trip's seconds.
 */
export function clockOnTrip(startSec: number, startAt: Date, now: Date): number {
  return Math.floor(startSec + (now.getTime() - startAt.getTime()) / 1000);
}

/** Door-to-door time and start, counting the walk to the first station (not when that station is "far"). */
export function doorToDoor(trip: Trip, start?: StartWalk): { minutes: number; start: number } {
  const walk = start && !start.far ? start.minutes : 0;
  return { minutes: trip.minutes + walk, start: trip.start - walk * 60 };
}
