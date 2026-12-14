import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork, displayName, headwayAt, searchStations, serviceDay } from "@/lib/network";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const station = (name: string) => net.stations.find((s) => s.name === name)!;

describe("network", () => {
  it("has the 8 lines, the Kelana Jaya line in order from Putra Heights to Gombak", () => {
    expect(net.lines.map((l) => l.id).sort()).toEqual(["AG", "BRT", "KGL", "KJ", "MR", "PH", "PYL", "SA"]);
    const kj = net.lines.find((l) => l.id === "KJ")!;
    expect(kj.dirs[0].stops).toHaveLength(37);
    expect(kj.dirs[0].stops[0]).toBe("KJ37");
    expect(kj.dirs[0].towards).toBe("Gombak");
    expect(kj.dirs[1].towards).toBe("Putra Heights");
    expect(kj.color).toBe("#D50032");
  });

  it("has increasing run times and a dwell at each stop", () => {
    for (const l of net.lines) {
      for (const d of l.dirs) {
        for (let i = 1; i < d.stops.length; i++) expect(d.arrive[i]).toBeGreaterThan(d.depart[i - 1]);
        for (let i = 0; i < d.stops.length; i++) expect(d.depart[i]).toBeGreaterThanOrEqual(d.arrive[i]);
      }
    }
  });

  it("merges same-named platforms into interchanges", () => {
    expect(station("Masjid Jamek").platforms).toHaveLength(3);
    expect(station("Titiwangsa").platforms.map((p) => p.lineId).sort()).toEqual(["AG", "MR", "PH", "PYL"]);
    // KL Sentral (Kelana Jaya, sponsor name) and KL Sentral (Monorail) are one station.
    expect(station("KL Sentral").platforms.map((p) => p.lineId).sort()).toEqual(["KJ", "MR"]);
    // "USJ 7" (Kelana Jaya) and "USJ7" (BRT) are the same place.
    expect(station("USJ 7").platforms.map((p) => p.lineId).sort()).toEqual(["BRT", "KJ"]);
  });

  it("links differently named stations on foot", () => {
    const names = net.walks.map((w) => [net.stations.find((s) => s.id === w.a)!.name, net.stations.find((s) => s.id === w.b)!.name]);
    expect(names).toContainEqual(["KL Sentral", "Muzium Negara"]);
    expect(names).toContainEqual(["Bukit Nanas", "Dang Wangi"]);
    expect(names).toContainEqual(["Merdeka", "Plaza Rakyat"]);
    expect(names).toContainEqual(["Persiaran KLCC", "KLCC"]);
  });

  it("shows clean names without sponsors", () => {
    expect(displayName("KL SENTRAL - REDONE")).toBe("KL Sentral");
    expect(displayName("BANDARAYA - UOB")).toBe("Bandaraya");
    expect(displayName("KAMPUNG BARU - CBP COOPBANK PERTAMA")).toBe("Kampung Baru");
    expect(displayName("DATO' KERAMAT")).toBe("Dato' Keramat");
    expect(displayName("UITM SHAH ALAM")).toBe("UiTM Shah Alam");
    expect(displayName("SunU-Monash")).toBe("SunU-Monash");
    expect(displayName("DATO' MENTERI - SA SENTRAL")).toBe("Dato' Menteri - SA Sentral");
  });

  it("finds stations however you type them", () => {
    expect(searchStations(net, "kl sentral")[0].name).toBe("KL Sentral");
    expect(searchStations(net, "BANDARAYA")[0].name).toBe("Bandaraya");
    expect(searchStations(net, "kampung baru")[0].name).toBe("Kampung Baru");
    expect(searchStations(net, "redone")[0].name).toBe("KL Sentral");
    expect(searchStations(net, "")).toEqual([]);
  });

  it("knows the service day in KL time", () => {
    expect(serviceDay(new Date("2026-12-11T02:00:00Z"))).toBe("MonFri"); // Fri 10:00 KL
    expect(serviceDay(new Date("2026-12-12T17:00:00Z"))).toBe("Sun"); // Sun 01:00 KL
    expect(serviceDay(new Date("2026-12-12T03:00:00Z"))).toBe("Sat");
  });

  it("runs more often at peak than off-peak, and not at all at night", () => {
    const d = net.lines.find((l) => l.id === "KJ")!.dirs[0];
    const peak = headwayAt(d, "MonFri", 8 * 3600)!;
    const off = headwayAt(d, "MonFri", 14 * 3600)!;
    expect(peak).toBeLessThanOrEqual(off);
    expect(headwayAt(d, "MonFri", 2 * 3600)).toBeNull();
  });
});

describe("platforms", () => {
  it("names a real line that stops there, even when stops.txt uses another route id", () => {
    const net = buildNetwork(parseFeed(bundledFiles()));
    const ids = new Set(net.lines.map((l) => l.id));
    for (const s of net.stations)
      for (const p of s.platforms) {
        expect(ids.has(p.lineId), `${s.name} ${p.lineId}`).toBe(true);
        const line = net.lines.find((l) => l.id === p.lineId)!;
        expect(line.dirs[0].stops.includes(p.stopId) || line.dirs[1].stops.includes(p.stopId), `${s.name} ${p.stopId}`).toBe(true);
      }
  });
});

describe("search ranking", () => {
  it("prefers a word that starts with the query, then shorter names", () => {
    const net = buildNetwork(parseFeed(bundledFiles()));
    expect(searchStations(net, "sentral")[0].name).toBe("KL Sentral");
    expect(searchStations(net, "klcc")[0].name).toBe("KLCC");
  });
});
