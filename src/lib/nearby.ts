import { distanceM } from "./geo";
import type { Station } from "./network";

/** Streets aren't straight lines: a walk is about 30% longer than the distance as the crow flies. */
const DETOUR = 1.3;
/** An easy walking pace, in metres a minute. */
const PACE = 75;
/** Beyond this, suggest driving or e-hailing instead of a walk time. */
export const FAR_M = 2500;

export function walkEstimate(metres: number): { minutes: number; far: boolean } {
  return { minutes: Math.ceil((metres * DETOUR) / PACE), far: metres > FAR_M };
}

export type NearbyStation = { station: Station; metres: number; minutes: number; far: boolean };

/** The `n` closest stations to a point, closest first. Works anywhere: far-away riders just get "far" results. */
export function nearestStations(stations: Station[], at: { lat: number; lon: number }, n = 5, opts: { stepFreeOnly?: boolean } = {}): NearbyStation[] {
  return stations
    .filter((s) => !opts.stepFreeOnly || s.stepFree)
    .map((station) => {
      const metres = Math.round(distanceM(at, station));
      return { station, metres, ...walkEstimate(metres) };
    })
    .sort((a, b) => a.metres - b.metres)
    .slice(0, Math.max(0, n));
}
