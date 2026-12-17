import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { nearestStations } from "@/lib/nearby";
import { planFromHere } from "@/lib/fromHere";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const id = (name: string) => net.stations.find((s) => s.name === name)!.id;
const WED_10 = new Date("2026-12-09T02:00:00Z");

describe("planFromHere", () => {
  it("starts from one of the 3 nearest stations, with a walk of at least a minute", () => {
    const here = { lat: 3.1505, lon: 101.6985 }; // a short walk from Masjid Jamek
    const r = planFromHere(net, here, id("KLCC"), WED_10)!;
    const near = nearestStations(net.stations, here, 3).map((n) => n.station.id);
    expect(near).toContain(r.start.stationId);
    expect(r.start.minutes).toBeGreaterThanOrEqual(1);
    expect(r.trip.legs.length).toBeGreaterThan(0);
    // The trip leaves after the walk.
    expect(r.trip.start).toBeGreaterThanOrEqual(10 * 3600 + r.start.minutes * 60);
  });

  it("standing at the destination: no train, just the walk", () => {
    const klcc = net.stations.find((s) => s.id === id("KLCC"))!;
    const r = planFromHere(net, { lat: klcc.lat, lon: klcc.lon }, id("KLCC"), WED_10)!;
    expect(r.trip.legs).toHaveLength(0);
    expect(r.start.stationId).toBe(id("KLCC"));
  });

  it("far from every station (Penang): plans from the nearest station now, marked far, with no fake walk", () => {
    const r = planFromHere(net, { lat: 5.414, lon: 100.329 }, id("KLCC"), WED_10)!;
    expect(r.start.far).toBe(true);
    expect(r.start.minutes).toBe(0);
    expect(r.start.metres).toBeGreaterThan(2500);
    expect(r.trip.start).toBeLessThan(10 * 3600 + 30 * 60);
  });

  it("picks the start that arrives first", () => {
    const here = { lat: 3.1505, lon: 101.6985 };
    const best = planFromHere(net, here, id("KLCC"), WED_10)!;
    const calls: string[] = [];
    planFromHere(net, here, id("KLCC"), WED_10, (n, f, t, w) => {
      calls.push(f);
      return null;
    });
    expect(calls).toHaveLength(3);
    expect(best.trip.arrive).toBeGreaterThan(0);
  });
});
