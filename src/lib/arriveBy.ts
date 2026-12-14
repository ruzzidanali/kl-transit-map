import type { Network } from "./network";
import type { Effect } from "./reports/effects";
import { planTrip, splitEndpointBlocks, type Trip } from "./route";

const WINDOW_SEC = 4 * 3600;
const STEP_SEC = 30;

/**
 * The latest departure that still arrives by `target`. The planner is FIFO (leaving later never
 * arrives earlier), so "arrives in time" flips once over the window: binary search for it.
 */
export function planArriveBy(
  net: Network,
  from: string,
  to: string,
  target: Date,
  all: Effect[] = [],
): { trip: Trip; leaveAt: Date; blockedFallback: boolean } | { trip: null; earliest: Trip | null; blockedFallback: boolean } {
  const { effects, endpointBlocked: blockedFallback } = splitEndpointBlocks(all, from, to);
  const at = (offset: number) => new Date(target.getTime() - offset * 1000);
  const ok = (offset: number) => {
    const t = planTrip(net, from, to, at(offset), effects);
    // Compare durations, not clock times, so a 00:20 target works for trains that left before midnight.
    return t !== null && t.arrive - t.start <= offset ? t : null;
  };
  // Offsets in seconds before the target: hi always works, lo never does.
  let hi = WINDOW_SEC;
  if (!ok(hi)) return { trip: null, earliest: planTrip(net, from, to, target, effects), blockedFallback };
  let lo = 0;
  if (ok(lo)) hi = lo;
  else
    while (hi - lo > STEP_SEC) {
      const mid = Math.floor((lo + hi) / 2);
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
  const trip = ok(hi)!;
  return { trip, leaveAt: at(hi), blockedFallback };
}
