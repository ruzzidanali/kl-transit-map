import { describe, expect, it } from "vitest";
import { planArriveBy } from "@/lib/arriveBy";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork, klSeconds } from "@/lib/network";
import { planTrip } from "@/lib/route";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const id = (n: string) => net.stations.find((s) => s.name === n)!.id;
const kl = (hhmm: string) => new Date(`2026-12-09T${hhmm}:00+08:00`);

describe("arrive by", () => {
  it("finds the latest departure that still arrives in time", () => {
    const res = planArriveBy(net, id("KL Sentral"), id("KLCC"), kl("09:00"));
    if (!("leaveAt" in res)) throw new Error("expected a trip");
    expect(res.trip.arrive).toBeLessThanOrEqual(9 * 3600);
    const oneLater = planTrip(net, id("KL Sentral"), id("KLCC"), new Date(res.leaveAt.getTime() + 60_000))!;
    expect(oneLater.arrive > 9 * 3600 || oneLater.legs[0].depart > res.trip.legs[0].depart).toBe(true);
    expect(klSeconds(res.leaveAt)).toBeLessThanOrEqual(res.trip.legs[0].depart);
  });
  it("works across changes", () => {
    const res = planArriveBy(net, id("Kajang"), id("Gombak"), kl("09:00"));
    if (!("leaveAt" in res)) throw new Error("expected a trip");
    expect(res.trip.arrive).toBeLessThanOrEqual(9 * 3600);
    for (let i = 1; i < res.trip.legs.length; i++) expect(res.trip.legs[i].depart).toBeGreaterThanOrEqual(res.trip.legs[i - 1].arrive);
  });
  it("before the first trains, says so and offers the earliest arrival", () => {
    const res = planArriveBy(net, id("KL Sentral"), id("KLCC"), kl("05:30"));
    expect(res.trip).toBeNull();
    if ("leaveAt" in res) throw new Error("expected none");
    expect(res.earliest!.legs[0].depart).toBeGreaterThanOrEqual(6 * 3600);
  });
});

describe("arrive by, review fixes", () => {
  it("a target just after midnight is met by an evening train", () => {
    const res = planArriveBy(net, id("KL Sentral"), id("KLCC"), new Date("2026-12-10T00:00:00+08:00"));
    if (!("leaveAt" in res)) throw new Error("expected a late train");
    expect(res.leaveAt.getTime()).toBeLessThan(new Date("2026-12-10T00:00:00+08:00").getTime());
  });
  it("a closure at the destination still gives a trip, flagged", () => {
    const klcc = id("KLCC");
    const res = planArriveBy(net, id("KL Sentral"), klcc, kl("09:00"), [{ stationId: klcc, lineId: null, kind: "block", until: 10 * 3600 }]);
    if (!("leaveAt" in res)) throw new Error("expected a trip");
    expect(res.blockedFallback).toBe(true);
  });
});
