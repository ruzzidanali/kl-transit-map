import { describe, expect, it } from "vitest";
import { effectsFrom } from "@/lib/reports/effects";
import type { Report } from "@/lib/reports/status";

const now = new Date("2026-12-09T02:00:00Z"); // 10:00 KL
const r = (over: Partial<Report>): Report => ({ id: "1", stationId: "masjid-jamek", lineId: "KJ", kind: "closed", note: null, source: "rider", sourceUrl: null, createdAt: now.getTime(), lastSeenAt: now.getTime(), status: "confirmed", stillCount: 1, clearedCount: 0, flagCount: 0, ...over });

describe("effectsFrom", () => {
  it("ignores unconfirmed reports", () => {
    expect(effectsFrom([r({ status: "unconfirmed" })], now)).toEqual([]);
  });
  it("a confirmed closure blocks that station and line until it expires", () => {
    expect(effectsFrom([r({})], now)).toEqual([{ stationId: "masjid-jamek", lineId: "KJ", kind: "block", until: 10 * 3600 + 30 * 60 }]);
  });
  it("a confirmed delay delays", () => {
    expect(effectsFrom([r({ kind: "delayed" })], now)[0].kind).toBe("delay");
  });
  it("packed and line-wide reports have no effect", () => {
    expect(effectsFrom([r({ kind: "packed" }), r({ stationId: null, source: "official" })], now)).toEqual([]);
  });
});
