/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The closest station within `maxM`, or null. */
export function nearestStation<S extends { lat: number; lon: number }>(stations: S[], at: { lat: number; lon: number }, maxM: number): S | null {
  let best: S | null = null;
  let bestD = maxM;
  for (const s of stations) {
    const d = distanceM(at, s);
    if (d <= bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** Report locations leave the phone rounded to 3 decimals (about 110 m). */
export function roundCoord(n: number): number {
  return Math.round(n * 1000) / 1000;
}
