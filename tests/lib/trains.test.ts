import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork, headwayAt } from "@/lib/network";
import { nextDepartures, trainsAt } from "@/lib/trains";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const WED_8 = new Date("2026-12-09T00:00:00Z"); // 08:00 KL
const kj = net.lines.find((l) => l.id === "KJ")!;

describe("trainsAt", () => {
  it("spaces Kelana Jaya trains one headway apart along the line, mid-afternoon", () => {
    // 14:00, well inside a steady off-peak band, so every train on the line left at that headway.
    const WED_14 = new Date("2026-12-09T06:00:00Z");
    const trains = trainsAt(net, WED_14).filter((t) => t.lineId === "KJ" && t.dir === 0);
    const dir = kj.dirs[0];
    const expected = dir.arrive[dir.arrive.length - 1] / headwayAt(dir, "MonFri", 14 * 3600)!;
    expect(trains.length).toBeGreaterThanOrEqual(Math.floor(expected) - 1);
    expect(trains.length).toBeLessThanOrEqual(Math.ceil(expected) + 1);
  });

  it("has no trains at 01:00", () => {
    expect(trainsAt(net, new Date("2026-12-08T17:00:00Z"))).toHaveLength(0);
  });

  it("moves trains forward as time passes", () => {
    const a = trainsAt(net, WED_8).find((t) => t.lineId === "KJ" && t.dir === 0 && t.from > 3)!;
    const later = trainsAt(net, new Date(WED_8.getTime() + 60_000)).find((t) => t.start === a.start && t.lineId === "KJ" && t.dir === 0)!;
    expect(later.from + later.t).toBeGreaterThan(a.from + a.t);
  });

  it("keeps every position on the line", () => {
    for (const t of trainsAt(net, WED_8)) {
      const n = net.lines.find((l) => l.id === t.lineId)!.dirs[t.dir].stops.length;
      expect(t.from).toBeGreaterThanOrEqual(0);
      expect(t.to).toBeLessThan(n);
      expect(t.t).toBeGreaterThanOrEqual(0);
      expect(t.t).toBeLessThanOrEqual(1);
    }
  });
});

describe("nextDepartures", () => {
  it("lists trains both ways at Masjid Jamek, soonest first, within a headway", () => {
    const mj = net.stations.find((s) => s.name === "Masjid Jamek")!;
    const deps = nextDepartures(net, mj.id, WED_8, 3);
    expect(deps.length).toBeGreaterThan(3);
    for (let i = 1; i < deps.length; i++) expect(deps[i].inSec).toBeGreaterThanOrEqual(deps[i - 1].inSec);
    expect(deps[0].inSec).toBeLessThanOrEqual(300);
    expect(new Set(deps.map((d) => d.towards)).size).toBeGreaterThan(1);
  });

  it("doesn't offer trains that end here", () => {
    const gombak = net.stations.find((s) => s.name === "Gombak")!;
    for (const d of nextDepartures(net, gombak.id, WED_8)) expect(d.towards).not.toBe("Gombak");
  });
});
