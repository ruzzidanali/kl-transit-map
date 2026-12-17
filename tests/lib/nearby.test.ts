import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { nearestStations, walkEstimate } from "@/lib/nearby";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));

describe("walkEstimate", () => {
  it("adds 30% for streets and walks 75 m a minute, rounding up", () => {
    expect(walkEstimate(500)).toEqual({ minutes: 9, far: false });
    expect(walkEstimate(0)).toEqual({ minutes: 0, far: false });
  });
  it("marks anything over 2.5 km as far", () => {
    expect(walkEstimate(2500).far).toBe(false);
    expect(walkEstimate(2600).far).toBe(true);
  });
});

describe("nearestStations", () => {
  it("puts the station you're standing at first", () => {
    const r = nearestStations(net.stations, { lat: 3.132852, lon: 101.687817 });
    expect(r).toHaveLength(5);
    expect(r[0].station.name).toBe("KL Sentral");
    expect(r[0].metres).toBeLessThan(300);
    for (let i = 1; i < r.length; i++) expect(r[i].metres).toBeGreaterThanOrEqual(r[i - 1].metres);
  });
  it("can keep only step-free stations", () => {
    const r = nearestStations(net.stations, { lat: 3.149, lon: 101.696 }, 5, { stepFreeOnly: true });
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) expect(x.station.stepFree).toBe(true);
  });
  it("far stations are marked far (rider in Penang)", () => {
    const r = nearestStations(net.stations, { lat: 5.414, lon: 100.329 });
    expect(r).toHaveLength(5);
    for (const x of r) expect(x.far).toBe(true);
  });
  it("asks for fewer and gets fewer", () => {
    expect(nearestStations(net.stations, { lat: 3.149, lon: 101.696 }, 3)).toHaveLength(3);
  });
});
