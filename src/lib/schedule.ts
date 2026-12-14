import type { Direction, ServiceDay } from "./network";

/**
 * The timetable made exact: within each frequency band, trains leave the first stop at the band's
 * start and then every headway. Both the trip planner and the moving trains use this, so the
 * "next train" you're told about is the one you see on the map.
 */
const cache = new WeakMap<Direction, Partial<Record<ServiceDay, number[]>>>();

/** Departure times (seconds since midnight) from the first stop of a direction on a service day. */
export function terminusDepartures(dir: Direction, day: ServiceDay): number[] {
  let byDay = cache.get(dir);
  if (!byDay) cache.set(dir, (byDay = {}));
  const hit = byDay[day];
  if (hit) return hit;
  const out: number[] = [];
  for (const b of dir.bands[day]) for (let t = b.from; t < b.to; t += b.headway) out.push(t);
  out.sort((a, b) => a - b);
  byDay[day] = out;
  return out;
}

/**
 * The first train leaving stop `i` at or after `sec`: when it leaves, and when it left the first stop.
 * Null when no more trains run that day.
 */
export function nextDeparture(dir: Direction, day: ServiceDay, i: number, sec: number): { at: number; start: number } | null {
  const deps = terminusDepartures(dir, day);
  const want = sec - dir.depart[i];
  let lo = 0;
  let hi = deps.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (deps[mid] < want) lo = mid + 1;
    else hi = mid;
  }
  if (lo >= deps.length) return null;
  return { at: deps[lo] + dir.depart[i], start: deps[lo] };
}
