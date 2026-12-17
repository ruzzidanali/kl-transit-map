import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork, klSeconds } from "@/lib/network";
import { planTrip } from "@/lib/route";
import { buildSteps, clockOnTrip, doorToDoor, rideProgress, stepAt, type Step } from "@/lib/guide/steps";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const id = (name: string) => net.stations.find((s) => s.name === name)!.id;
const WED_10 = new Date("2026-12-09T02:00:00Z");
const ride = (s: Step[]) => s.filter((x): x is Extract<Step, { kind: "ride" }> => x.kind === "ride");

describe("buildSteps", () => {
  it("Kajang → Gombak: enter, platform, ride, then change + platform + ride for each change, then exit", () => {
    const trip = planTrip(net, id("Kajang"), id("Gombak"), WED_10)!;
    const steps = buildSteps(net, trip);
    const kinds = steps.map((s) => s.kind);
    expect(kinds[0]).toBe("enter");
    expect(kinds[1]).toBe("platform");
    expect(kinds[2]).toBe("ride");
    expect(kinds[kinds.length - 1]).toBe("exit");
    expect(kinds.filter((k) => k === "ride")).toHaveLength(trip.legs.length);
    expect(kinds.filter((k) => k === "platform")).toHaveLength(trip.legs.length);
    expect(kinds.filter((k) => k === "change").length).toBeGreaterThanOrEqual(trip.legs.length - 1);
    for (let i = 1; i < steps.length; i++) expect(steps[i].at).toBeGreaterThanOrEqual(steps[i - 1].at);
  });

  it("a ride lists every stop from boarding to getting off, with times going up", () => {
    const trip = planTrip(net, id("KL Sentral"), id("KLCC"), WED_10)!;
    const r = ride(buildSteps(net, trip))[0];
    expect(r.stops[0].stationId).toBe(id("KL Sentral"));
    expect(r.stops[r.stops.length - 1].stationId).toBe(id("KLCC"));
    expect(r.stops[0].time).toBe(trip.legs[0].depart);
    expect(r.stops[r.stops.length - 1].time).toBe(trip.legs[0].arrive);
    for (let i = 1; i < r.stops.length; i++) expect(r.stops[i].time).toBeGreaterThan(r.stops[i - 1].time);
  });

  it("with a walk from my location, the first step is the walk", () => {
    const trip = planTrip(net, id("Masjid Jamek"), id("KLCC"), WED_10)!;
    const steps = buildSteps(net, trip, { stationId: id("Masjid Jamek"), minutes: 7 });
    expect(steps[0]).toEqual({ kind: "walkTo", stationId: id("Masjid Jamek"), minutes: 7, at: trip.start - 7 * 60 });
    expect(steps[1].kind).toBe("enter");
  });

  it("empty trip (already there) is just the exit", () => {
    const trip = planTrip(net, id("KLCC"), id("KLCC"), WED_10)!;
    const steps = buildSteps(net, trip, undefined, id("KLCC"));
    expect(steps.map((s) => s.kind)).toEqual(["exit"]);
  });
});

describe("stepAt and rideProgress", () => {
  const trip = planTrip(net, id("KL Sentral"), id("KLCC"), WED_10)!;
  const steps = buildSteps(net, trip);
  const r = ride(steps)[0];

  it("clamps before the start and after the end", () => {
    expect(stepAt(steps, 0)).toBe(0);
    expect(stepAt(steps, klSeconds(WED_10) - 3600)).toBe(0);
    expect(stepAt(steps, trip.arrive + 3600)).toBe(steps.length - 1);
  });

  it("is on the ride step while the train is moving", () => {
    const mid = Math.floor((trip.legs[0].depart + trip.legs[0].arrive) / 2);
    expect(steps[stepAt(steps, mid)].kind).toBe("ride");
  });

  it("counts stops left and warns one stop before getting off", () => {
    const atStart = rideProgress(r, r.stops[0].time);
    expect(atStart.passed).toBe(0);
    expect(atStart.left).toBe(r.stops.length - 1);
    expect(atStart.next).toBe(r.stops[1].stationId);
    const lastSegment = rideProgress(r, r.stops[r.stops.length - 2].time);
    expect(lastSegment.left).toBe(1);
    expect(lastSegment.alightSoon).toBe(true);
    expect(rideProgress(r, r.stops[0].time).alightSoon).toBe(r.stops.length === 2);
  });
});

describe("change steps", () => {
  it("name the line to change to", () => {
    const trip = planTrip(net, id("Kajang"), id("Gombak"), WED_10)!;
    const steps = buildSteps(net, trip);
    const changes = steps.filter((s): s is Extract<Step, { kind: "change" }> => s.kind === "change" && s.fromLeg >= 0);
    expect(changes.length).toBeGreaterThan(0);
    for (const c of changes) expect(c.toLineId).toBe(trip.legs[c.fromLeg + 1].lineId);
  });
});

describe("clockOnTrip", () => {
  it("counts seconds on the trip's own day, so a trip tomorrow morning stays on its first step tonight", () => {
    // Asked at 22:00 for a trip starting 06:30 tomorrow (KL).
    const startAt = new Date("2026-12-09T22:30:00Z"); // 06:30 KL on the 10th
    const tonight = new Date("2026-12-09T14:00:00Z"); // 22:00 KL on the 9th
    const sec = clockOnTrip(6.5 * 3600, startAt, tonight);
    expect(sec).toBe(6.5 * 3600 - 8.5 * 3600);
    const trip = planTrip(net, id("KL Sentral"), id("KLCC"), WED_10)!;
    expect(stepAt(buildSteps(net, trip), sec)).toBe(0);
  });
  it("keeps going past midnight instead of jumping back", () => {
    const startAt = new Date("2026-12-09T15:50:00Z"); // 23:50 KL
    expect(clockOnTrip(23 * 3600 + 50 * 60, startAt, new Date("2026-12-09T16:05:00Z"))).toBe(24 * 3600 + 5 * 60);
  });
});

describe("doorToDoor", () => {
  it("adds the walk to the station to the trip time and start", () => {
    const trip = planTrip(net, id("KL Sentral"), id("KLCC"), WED_10)!;
    expect(doorToDoor(trip, { stationId: id("KL Sentral"), minutes: 9 })).toEqual({ minutes: trip.minutes + 9, start: trip.start - 9 * 60 });
    expect(doorToDoor(trip)).toEqual({ minutes: trip.minutes, start: trip.start });
    expect(doorToDoor(trip, { stationId: id("KL Sentral"), minutes: 0, far: true, metres: 4200 })).toEqual({ minutes: trip.minutes, start: trip.start });
  });
});
