/** Hand directions to the maps app the rider already uses: no keys, no costs, navigation they trust. */
export type MapsLink = { app: "apple" | "google" | "waze"; mode: "walk" | "drive"; url: string };

export function directionLinks(p: { lat: number; lon: number }, ios: boolean): MapsLink[] {
  const ll = `${p.lat},${p.lon}`;
  const google: MapsLink = { app: "google", mode: "walk", url: `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=walking` };
  const apple: MapsLink = { app: "apple", mode: "walk", url: `https://maps.apple.com/?daddr=${ll}&dirflg=w` };
  const waze: MapsLink = { app: "waze", mode: "drive", url: `https://waze.com/ul?ll=${ll}&navigate=yes` };
  return ios ? [apple, google, waze] : [google, apple, waze];
}

/** iPhone, iPod, or an iPad (which reports itself as a Mac but has a touch screen). */
export function isIOS(ua: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}
