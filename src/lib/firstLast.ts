import type { Network, ServiceDay } from "./network";
import { terminusDepartures } from "./schedule";

/** First and last departure from each line's starting station, per direction (seconds since midnight, KL). */
export function firstLastTrains(net: Network, day: ServiceDay) {
  return net.lines.flatMap((l) =>
    l.dirs.map((d, i) => {
      const deps = terminusDepartures(d, day);
      return { lineId: l.id, dir: i as 0 | 1, from: net.stationOf[d.stops[0]], towards: d.towards, first: deps[0] ?? NaN, last: deps[deps.length - 1] ?? NaN };
    }),
  );
}
