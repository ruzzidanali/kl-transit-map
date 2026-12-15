import { describe, expect, it } from "vitest";
import { alertsFor, liveBanners } from "@/lib/reports/alerts";
import type { Report } from "@/lib/reports/status";

const NOW = Date.UTC(2026, 11, 9, 2, 0);
const r = (over: Partial<Report>): Report => ({ id: "1", stationId: "putrajaya-sentral", lineId: null, kind: "packed", note: null, source: "rider", sourceUrl: null, createdAt: NOW, lastSeenAt: NOW, status: "confirmed", stillCount: 1, clearedCount: 0, flagCount: 0, ...over });
const ctx = { tripStations: ["kl-sentral", "masjid-jamek"], tripLines: ["KJ"], following: { stations: ["putrajaya-sentral"], lines: [] }, openStation: null };

describe("alertsFor", () => {
  it("alerts for a report at a trip station", () => {
    expect(alertsFor([r({ id: "a", stationId: "masjid-jamek" })], new Set(), ctx, NOW).map((x) => x.id)).toEqual(["a"]);
  });
  it("does not repeat a report already shown", () => {
    expect(alertsFor([r({ id: "a", stationId: "masjid-jamek" })], new Set(["a"]), ctx, NOW)).toEqual([]);
  });
  it("alerts for a followed station without a trip", () => {
    expect(alertsFor([r({ id: "b" })], new Set(), { ...ctx, tripStations: [], tripLines: [] }, NOW).map((x) => x.id)).toEqual(["b"]);
  });
  it("ignores expired reports", () => {
    expect(alertsFor([r({ id: "c", lastSeenAt: NOW - 31 * 60_000 })], new Set(), ctx, NOW)).toEqual([]);
  });
  it("alerts for a line-wide report on a trip line", () => {
    expect(alertsFor([r({ id: "d", stationId: null, lineId: "KJ", source: "official" })], new Set(), ctx, NOW).map((x) => x.id)).toEqual(["d"]);
  });
  it("ignores reports elsewhere", () => {
    expect(alertsFor([r({ id: "e", stationId: "kajang" })], new Set(), ctx, NOW)).toEqual([]);
  });
});

describe("banners follow the live reports", () => {
  it("drop a banner once its report is cleared, hidden or expired, and keep the rest up to date", () => {
    const a = r({ id: "a", stationId: "masjid-jamek" });
    const b = r({ id: "b", stationId: "kl-sentral" });
    const bNow = { ...b, stillCount: 3 };
    expect(liveBanners([a, b], [bNow]).map((x) => [x.id, x.stillCount])).toEqual([["b", 3]]);
    expect(liveBanners([a], [])).toEqual([]);
  });
});
