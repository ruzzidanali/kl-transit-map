import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { layoutFor } from "@/data/layout";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const layout = layoutFor(net);

/** Distance from point p to segment ab. */
function segDist(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

describe("schematic layout", () => {
  it("places every station", () => {
    for (const s of net.stations) expect(layout.stations[s.id]).toBeDefined();
  });

  it("draws every line at 0°, 45° or 90°", () => {
    for (const [id, path] of Object.entries(layout.paths)) {
      for (let i = 1; i < path.length; i++) {
        const a = (Math.atan2(path[i].y - path[i - 1].y, path[i].x - path[i - 1].x) * 180) / Math.PI;
        const off = Math.abs(((a % 45) + 45) % 45);
        expect(Math.min(off, 45 - off), `${id} segment ${i}`).toBeLessThan(0.5);
      }
    }
  });

  it("puts each line's stations on its path", () => {
    for (const line of net.lines) {
      const path = layout.paths[line.id];
      for (const stop of line.dirs[0].stops) {
        const p = layout.stations[net.stationOf[stop]];
        const d = Math.min(...path.slice(1).map((b, i) => segDist(p, path[i], b)));
        expect(d, `${line.id} ${stop}`).toBeLessThan(1e-6);
      }
    }
  });

  it("keeps stations apart, and other lines clear of stations they don't serve", () => {
    const pts = net.stations.map((s) => ({ s, p: layout.stations[s.id] }));
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i].p.x - pts[j].p.x, pts[i].p.y - pts[j].p.y), `${pts[i].s.name} / ${pts[j].s.name}`).toBeGreaterThan(0.45);
      }
    }
    for (const line of net.lines) {
      const served = new Set(line.dirs[0].stops.map((id) => net.stationOf[id]));
      const path = layout.paths[line.id];
      for (const { s, p } of pts) {
        if (served.has(s.id)) continue;
        const d = Math.min(...path.slice(1).map((b, i) => segDist(p, path[i], b)));
        expect(d, `${line.id} passes over ${s.name}`).toBeGreaterThan(0.3);
      }
    }
  });

  it("orders each line's stops along its path", () => {
    for (const line of net.lines) {
      const at = layout.stopAt[line.id];
      for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
      expect(at[0]).toBe(0);
      expect(at[at.length - 1]).toBeCloseTo(1, 9);
    }
  });
});
