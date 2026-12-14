/** Small polyline helpers for drawing lines, routes and trains on the schematic. */
export type P = { x: number; y: number };

export function lengths(pts: P[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return cum;
}

/** The point at fraction f (0..1) of the way along a polyline. */
export function pointAt(pts: P[], cum: number[], f: number): P {
  const d = Math.min(1, Math.max(0, f)) * cum[cum.length - 1];
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const span = cum[i] - cum[i - 1] || 1;
  const t = (d - cum[i - 1]) / span;
  return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
}

/** The part of a polyline between fractions f0 and f1 (reversed when f1 < f0). */
export function subPath(pts: P[], cum: number[], f0: number, f1: number): P[] {
  const total = cum[cum.length - 1];
  const [a, b] = f0 <= f1 ? [f0, f1] : [f1, f0];
  const out: P[] = [pointAt(pts, cum, a)];
  for (let i = 1; i < pts.length - 1; i++) {
    const f = cum[i] / total;
    if (f > a && f < b) out.push(pts[i]);
  }
  out.push(pointAt(pts, cum, b));
  return f0 <= f1 ? out : out.reverse();
}

/**
 * The same polyline shifted sideways by d (positive = to the left of travel, in screen terms
 * y-down), with mitred corners, so two lines sharing track can run side by side.
 */
export function offsetPolyline(pts: P[], d: number): P[] {
  if (!d || pts.length < 2) return pts;
  const normals = pts.slice(1).map((b, i) => {
    const a = pts[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.y - a.y) / l, y: -(b.x - a.x) / l };
  });
  return pts.map((p, i) => {
    const n0 = normals[Math.max(0, i - 1)];
    const n1 = normals[Math.min(normals.length - 1, i)];
    let mx = n0.x + n1.x;
    let my = n0.y + n1.y;
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml;
    my /= ml;
    const scale = 1 / Math.max(0.5, mx * n1.x + my * n1.y);
    return { x: p.x + mx * d * scale, y: p.y + my * d * scale };
  });
}

export const toPathD = (pts: P[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join("");
