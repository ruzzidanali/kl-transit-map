import { describe, expect, it } from "vitest";
import { PointerTracker } from "@/lib/gestures";

describe("map gestures", () => {
  it("one finger pans", () => {
    const g = new PointerTracker();
    g.down(1, 100, 100, true);
    expect(g.move(1, 110, 130)).toEqual({ kind: "pan", dx: 10, dy: 30 });
  });
  it("two fingers moving apart zoom in around their middle", () => {
    const g = new PointerTracker();
    g.down(1, 100, 100, true);
    g.down(2, 200, 100, false);
    const r = g.move(2, 300, 100);
    expect(r?.kind).toBe("pinch");
    if (r?.kind === "pinch") {
      expect(r.scale).toBeCloseTo(2);
      expect(r.cx).toBe(150);
    }
  });
  it("a finger that was never seen lifting doesn't turn the next swipe into a zoom", () => {
    const g = new PointerTracker();
    g.down(1, 100, 100, true); // its pointerup never arrives (iOS)
    g.down(5, 50, 300, true); // a new touch starts: primary again
    expect(g.move(5, 50, 200)).toEqual({ kind: "pan", dx: 0, dy: -100 });
  });
  it("a real pinch after a lost finger still zooms", () => {
    const g = new PointerTracker();
    g.down(1, 0, 0, true);
    g.down(7, 100, 100, true);
    g.down(8, 200, 100, false);
    expect(g.move(8, 300, 100)?.kind).toBe("pinch");
  });
});
