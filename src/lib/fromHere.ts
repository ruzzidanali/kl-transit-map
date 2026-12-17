import type { StartWalk } from "./guide/steps";
import { nearestStations } from "./nearby";
import { klSeconds, type Network } from "./network";
import { planTrip, type Trip } from "./route";

type Planner = (net: Network, from: string, to: string, when: Date) => Trip | null;

/**
 * "From: my location": try the 3 nearest stations, each leaving after the walk there,
 * and keep the one that gets the rider to `toStation` first.
 */
export function planFromHere(net: Network, at: { lat: number; lon: number }, toStation: string, when: Date, plan: Planner = planTrip): { trip: Trip; start: StartWalk } | null {
  let best: { trip: Trip; start: StartWalk } | null = null;
  const near = nearestStations(net.stations, at, 3);
  // Too far to walk (e.g. outside the Klang Valley): plan from the nearest station, now, with no fake walk time.
  if (near[0]?.far) {
    const n = near[0];
    const start: StartWalk = { stationId: n.station.id, minutes: 0, far: true, metres: n.metres };
    if (n.station.id === toStation) return { trip: { legs: [], walks: [], start: klSeconds(when), arrive: klSeconds(when), minutes: 0 }, start };
    const trip = plan(net, n.station.id, toStation, when);
    return trip ? { trip, start } : null;
  }
  for (const n of near) {
    const minutes = Math.max(1, n.minutes);
    // Walking straight to the destination station beats any train from somewhere else.
    if (n.station.id === toStation) {
      const t = Math.round(klSeconds(when) + minutes * 60);
      const direct = { legs: [], walks: [], start: t, arrive: t, minutes: 0 } satisfies Trip;
      if (!best || direct.arrive <= best.trip.arrive) best = { trip: direct, start: { stationId: n.station.id, minutes } };
      continue;
    }
    const trip = plan(net, n.station.id, toStation, new Date(when.getTime() + minutes * 60_000));
    if (trip && (!best || trip.arrive < best.trip.arrive)) best = { trip, start: { stationId: n.station.id, minutes } };
  }
  return best;
}
