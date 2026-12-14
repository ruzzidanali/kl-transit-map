export type Gesture = { kind: "pan"; dx: number; dy: number } | { kind: "pinch"; scale: number; cx: number; cy: number };

/**
 * Turns pointer events into pan and pinch. A new touch sequence (a primary pointer going down)
 * forgets every earlier finger, because iOS sometimes never reports a finger lifting; a stale
 * finger would otherwise turn a one-finger swipe into a "pinch".
 */
export class PointerTracker {
  private pts = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; cx: number; cy: number } | null = null;

  get count() {
    return this.pts.size;
  }

  down(id: number, x: number, y: number, isPrimary: boolean) {
    if (isPrimary) this.pts.clear();
    this.pts.set(id, { x, y });
    this.pinch = null;
    if (this.pts.size === 2) {
      const [a, b] = [...this.pts.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    }
  }

  move(id: number, x: number, y: number): Gesture | null {
    const prev = this.pts.get(id);
    if (!prev) return null;
    this.pts.set(id, { x, y });
    if (this.pts.size === 2 && this.pinch) {
      const [a, b] = [...this.pts.values()];
      return { kind: "pinch", scale: Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.d, cx: this.pinch.cx, cy: this.pinch.cy };
    }
    if (this.pts.size === 1) return { kind: "pan", dx: x - prev.x, dy: y - prev.y };
    return null;
  }

  up(id: number) {
    this.pts.delete(id);
    if (this.pts.size < 2) this.pinch = null;
  }
}
