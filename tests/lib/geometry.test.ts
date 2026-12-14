import { describe, expect, it } from "vitest";
import { lengths, offsetPolyline, pointAt, subPath, toPathD } from "@/lib/geometry";

const L = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
const cum = lengths(L);

describe("geometry", () => {
  it("finds points along a polyline", () => {
    expect(cum).toEqual([0, 10, 20]);
    expect(pointAt(L, cum, 0.25)).toEqual({ x: 5, y: 0 });
    expect(pointAt(L, cum, 0.75)).toEqual({ x: 10, y: 5 });
    expect(pointAt(L, cum, 2)).toEqual({ x: 10, y: 10 });
  });

  it("cuts out the stretch between two fractions, either way round", () => {
    expect(subPath(L, cum, 0.25, 0.75)).toEqual([{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
    expect(subPath(L, cum, 0.75, 0.25)).toEqual([{ x: 10, y: 5 }, { x: 10, y: 0 }, { x: 5, y: 0 }]);
  });

  it("offsets sideways with a square corner kept square", () => {
    const o = offsetPolyline(L, 1);
    expect(o[0].x).toBeCloseTo(0, 6);
    expect(o[0].y).toBeCloseTo(-1, 6); // left of travel heading +x, with y down, is -y
    expect(o[1].x).toBeCloseTo(11, 6);
    expect(o[1].y).toBeCloseTo(-1, 6);
    expect(o[2].x).toBeCloseTo(11, 6);
  });

  it("writes SVG path data", () => {
    expect(toPathD([{ x: 0, y: 0 }, { x: 1.234, y: 2 }])).toBe("M0.00,0.00L1.23,2.00");
  });
});
