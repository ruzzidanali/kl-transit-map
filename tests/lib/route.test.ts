import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { planTrip, planWithReports } from "@/lib/route";
import type { Report } from "@/lib/reports/status";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const id = (name: string) => net.stations.find((s) => s.name === name)!.id;
const lineName = (lineId: string) => net.lines.find((l) => l.id === lineId)!.short;
/** Wednesday 9 Dec 2026, 10:00 in KL. */
const WED_10 = new Date("2026-12-09T02:00:00Z");

describe("planTrip", () => {
  it("KL Sentral → KLCC: straight through on the Kelana Jaya line, towards Gombak", () => {
    const t = planTrip(net, id("KL Sentral"), id("KLCC"), WED_10)!;
    expect(t.legs).toHaveLength(1);
    expect(t.legs[0].lineId).toBe("KJ");
    expect(t.legs[0].towards).toBe("Gombak");
    expect(t.legs[0].stations[0]).toBe(id("KL Sentral"));
    expect(t.legs[0].stations[t.legs[0].stations.length - 1]).toBe(id("KLCC"));
    expect(t.minutes).toBeGreaterThan(5);
    expect(t.minutes).toBeLessThan(25);
  });

  it("TRX → Titiwangsa: one ride on the Putrajaya line", () => {
    const t = planTrip(net, id("Tun Razak Exchange"), id("Titiwangsa"), WED_10)!;
    expect(t.legs.map((l) => lineName(l.lineId))).toEqual(["PYL"]);
  });

  it("Pasar Seni → Bukit Bintang: on the Kajang line", () => {
    const t = planTrip(net, id("Pasar Seni"), id("Bukit Bintang"), WED_10)!;
    expect(t.legs.map((l) => l.lineId)).toEqual(["KGL"]);
    expect(t.legs[0].towards).toBe("Kajang");
  });

  it("Kajang → Gombak: across town, with at most two changes, ending on the Kelana Jaya line", () => {
    const t = planTrip(net, id("Kajang"), id("Gombak"), WED_10)!;
    expect(t.legs.length).toBeGreaterThanOrEqual(2);
    expect(t.legs.length).toBeLessThanOrEqual(3);
    expect(t.walks.length).toBe(t.legs.length - 1);
    expect(t.legs[0].lineId).toBe("KGL");
    expect(t.legs[t.legs.length - 1].lineId).toBe("KJ");
  });

  it("prefers one change over two when the time is about the same", () => {
    // Masjid Jamek → Bukit Bintang: the Kajang line from Pasar Seni, or the Monorail, not a three-train tour.
    const t = planTrip(net, id("Masjid Jamek"), id("Bukit Bintang"), WED_10)!;
    expect(t.legs.length).toBeLessThanOrEqual(2);
  });

  it("puts every leg's 'towards' at the end it heads for", () => {
    for (const [a, b] of [["Gombak", "Putra Heights"], ["Putrajaya Sentral", "Kwasa Damansara"], ["Ampang", "Sentul Timur"], ["Johan Setia", "Bandar Utama"]]) {
      const t = planTrip(net, id(a), id(b), WED_10)!;
      for (const leg of t.legs) {
        const line = net.lines.find((l) => l.id === leg.lineId)!;
        const dir = line.dirs[leg.dir];
        expect(net.stationOf[dir.stops[dir.stops.length - 1]]).toBe(net.stations.find((s) => s.name === leg.towards)!.id);
        expect(leg.toIdx).toBeGreaterThan(leg.fromIdx);
      }
    }
  });

  it("chains legs in time: each train leaves after you reach its platform", () => {
    const t = planTrip(net, id("Kajang"), id("Gombak"), WED_10)!;
    expect(t.legs[0].depart).toBeGreaterThanOrEqual(t.start);
    for (let i = 1; i < t.legs.length; i++) expect(t.legs[i].depart).toBeGreaterThanOrEqual(t.legs[i - 1].arrive + 240);
    expect(t.arrive).toBe(t.legs[t.legs.length - 1].arrive);
  });

  it("answers a trip to the same station with no legs", () => {
    const t = planTrip(net, id("KLCC"), id("KLCC"), WED_10)!;
    expect(t.legs).toHaveLength(0);
    expect(t.minutes).toBe(0);
  });

  it("walks between linked stations without boarding a train", () => {
    const t = planTrip(net, id("KL Sentral"), id("Muzium Negara"), WED_10)!;
    expect(t.legs).toHaveLength(0);
    expect(t.walks).toHaveLength(1);
  });

  it("at 01:00 plans for the first train of the morning", () => {
    const t = planTrip(net, id("KL Sentral"), id("KLCC"), new Date("2026-12-08T17:00:00Z"))!;
    expect(t.legs[0].depart).toBeGreaterThanOrEqual(6 * 3600);
    expect(t.legs[0].waitSec).toBeGreaterThan(4 * 3600);
  });

  it("finds nothing once the last trains have gone", () => {
    expect(planTrip(net, id("Kajang"), id("Gombak"), new Date("2026-12-09T15:58:00Z"))).toBeNull(); // 23:58
  });
});

describe("walks in a trip", () => {
  it("say which leg they follow, including a walk at the very end", () => {
    const net = buildNetwork(parseFeed(bundledFiles()));
    const id = (n: string) => net.stations.find((s) => s.name === n)!.id;
    const trip = planTrip(net, id("Ampang"), id("KLCC"), new Date("2026-12-09T02:00:00Z"))!;
    const last = trip.walks[trip.walks.length - 1];
    if (last.to === id("KLCC")) expect(last.after).toBe(trip.legs.length - 1);
    for (const w of trip.walks) expect(w.after >= -1 && w.after < trip.legs.length).toBe(true);
  });
});

describe("planning with reports", () => {
  const net = buildNetwork(parseFeed(bundledFiles()));
  const id = (n: string) => net.stations.find((s) => s.name === n)!.id;
  const when = new Date("2026-12-09T02:00:00Z"); // 10:00 KL
  const later = 11 * 3600;

  it("a block at Masjid Jamek on KJ keeps KJ trips from passing it", () => {
    const trip = planTrip(net, id("KL Sentral"), id("KLCC"), when, [{ stationId: id("Masjid Jamek"), lineId: "KJ", kind: "block", until: later }])!;
    expect(trip).not.toBeNull();
    for (const l of trip.legs) if (l.lineId === "KJ") expect(l.stations.includes(id("Masjid Jamek"))).toBe(false);
  });
  it("a delay at Pasar Seni on KJ makes the trip 10 min later", () => {
    const plain = planTrip(net, id("KL Sentral"), id("KLCC"), when)!;
    const slow = planTrip(net, id("KL Sentral"), id("KLCC"), when, [{ stationId: id("Pasar Seni"), lineId: "KJ", kind: "delay", until: later }])!;
    expect(slow.arrive - plain.arrive).toBeGreaterThanOrEqual(540);
  });
  it("an effect that ended before the trip changes nothing", () => {
    const plain = planTrip(net, id("KL Sentral"), id("KLCC"), when)!;
    const t = planTrip(net, id("KL Sentral"), id("KLCC"), when, [{ stationId: id("Masjid Jamek"), lineId: "KJ", kind: "block", until: 9 * 3600 }])!;
    expect(t.arrive).toBe(plain.arrive);
  });
  it("a closure at the destination falls back to the normal trip with a warning", () => {
    const rep: Report = { id: "r", stationId: id("KLCC"), lineId: null, kind: "closed", note: null, source: "rider", sourceUrl: null, createdAt: when.getTime(), lastSeenAt: when.getTime(), status: "confirmed", stillCount: 1, clearedCount: 0, flagCount: 0 };
    const res = planWithReports(net, id("KL Sentral"), id("KLCC"), when, [rep], when);
    expect(res.blockedFallback).toBe(true);
    expect(res.trip).not.toBeNull();
    expect(res.notes.map((n) => n.reportId)).toContain("r");
  });
});
