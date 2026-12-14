import { parseCsv } from "./csv";

/** The parts of a GTFS feed the map uses. Field names follow the GTFS spec. */
export type Feed = {
  routes: { route_id: string; route_short_name: string; route_long_name: string; route_color: string }[];
  stops: { stop_id: string; stop_name: string; stop_lat: string; stop_lon: string; route_id: string; isOKU?: string }[];
  trips: { route_id: string; service_id: string; trip_id: string; trip_headsign: string; direction_id: string }[];
  stopTimes: { trip_id: string; arrival_time: string; departure_time: string; stop_id: string; stop_sequence: string; direction_id?: string }[];
  frequencies: { trip_id: string; start_time: string; end_time: string; headway_secs: string }[];
};

const FILES = { routes: "routes.txt", stops: "stops.txt", trips: "trips.txt", stopTimes: "stop_times.txt", frequencies: "frequencies.txt" } as const;

/** Parse a feed given as file name → text (from the live zip or the bundled copy). */
export function parseFeed(files: Record<string, string>): Feed {
  const read = (name: string) => {
    const text = files[name];
    if (text === undefined) throw new Error(`GTFS feed is missing ${name}`);
    return parseCsv(text);
  };
  return {
    routes: read(FILES.routes) as Feed["routes"],
    stops: read(FILES.stops) as Feed["stops"],
    trips: read(FILES.trips) as Feed["trips"],
    stopTimes: read(FILES.stopTimes) as Feed["stopTimes"],
    frequencies: read(FILES.frequencies) as Feed["frequencies"],
  };
}

/** "6:02:21" → seconds since midnight (GTFS allows hours past 24). */
export function gtfsSeconds(t: string): number {
  const [h, m, s] = t.split(":").map(Number);
  return h * 3600 + m * 60 + (s || 0);
}
