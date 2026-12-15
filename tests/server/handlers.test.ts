import { beforeEach, describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { handleCreateReport, handleVote, type HandlerCtx } from "@/server/handlers";
import { MemoryRepo } from "@/server/memoryRepo";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const st = (n: string) => net.stations.find((s) => s.name === n)!;
const NOW = Date.UTC(2026, 11, 9, 2, 0);
const MJ = st("Masjid Jamek");

let repo: MemoryRepo;
let ctx: HandlerCtx;
beforeEach(() => {
  process.env.HASH_SALT = "test-salt-0123456789abcdef";
  repo = new MemoryRepo();
  ctx = { repo, ip: "203.0.113.7", now: NOW, net, verify: async () => true };
});
const body = (over: Record<string, unknown> = {}) => ({ stationId: MJ.id, kind: "delayed", lat: MJ.lat, lon: MJ.lon, deviceId: "device-aaaaaaaaaaaaaaaa", ...over });

describe("create report", () => {
  it("accepts a rider at the station", async () => {
    const res = await handleCreateReport(body(), ctx);
    expect(res.status).toBe(201);
    const id = (res.json as { id: string }).id;
    expect((await repo.getReport(id))!.status).toBe("unconfirmed");
  });
  it("rejects a rider 500 m away", async () => {
    const res = await handleCreateReport(body({ lat: MJ.lat + 0.0045 }), ctx);
    expect(res.status).toBe(403);
  });
  it("accepts a rider 300 m away", async () => {
    expect((await handleCreateReport(body({ lat: MJ.lat + 0.0027 }), ctx)).status).toBe(201);
  });
  it("rejects bad input", async () => {
    expect((await handleCreateReport(body({ kind: "fire" }), ctx)).status).toBe(400);
    expect((await handleCreateReport(body({ stationId: "atlantis" }), ctx)).status).toBe(400);
    expect((await handleCreateReport(body({ lineId: "ZZ" }), ctx)).status).toBe(400);
    expect((await handleCreateReport({}, ctx)).status).toBe(400);
  });
  it("limits one device to 3 reports an hour", async () => {
    const stations = ["Masjid Jamek", "Pasar Seni", "Dang Wangi", "Bandaraya"].map(st);
    const codes = [];
    for (const s of stations) codes.push((await handleCreateReport(body({ stationId: s.id, lat: s.lat, lon: s.lon }), ctx)).status);
    expect(codes).toEqual([201, 201, 201, 429]);
  });
  it("limits one device to one report per station per 15 min", async () => {
    await handleCreateReport(body(), ctx);
    expect((await handleCreateReport(body({ kind: "packed" }), ctx)).status).toBe(429);
  });
  it("limits one network address to 20 an hour", async () => {
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await handleCreateReport(body({ deviceId: `device-${i}-xxxxxxxxxxxxxx`, kind: i % 2 ? "packed" : "delayed" }), ctx)).status;
    expect(last).toBe(429);
  });
  it("rejects a failed bot check", async () => {
    expect((await handleCreateReport(body(), { ...ctx, verify: async () => false })).status).toBe(403);
  });
  it("merges the same report from a second rider and confirms it", async () => {
    const a = await handleCreateReport(body(), ctx);
    const b = await handleCreateReport(body({ deviceId: "device-bbbbbbbbbbbbbbbb" }), { ...ctx, ip: "192.0.2.44", now: NOW + 60_000 });
    expect(b.status).toBe(201);
    expect((b.json as { merged: boolean }).merged).toBe(true);
    expect((b.json as { id: string }).id).toBe((a.json as { id: string }).id);
    expect((await repo.getReport((a.json as { id: string }).id))!.status).toBe("confirmed");
  });
  it("answers 503 with no backend", async () => {
    expect((await handleCreateReport(body(), { ...ctx, repo: null })).status).toBe(503);
  });
  it("stores no raw device id, IP or coordinates", async () => {
    await handleCreateReport(body({ note: "slow" }), ctx);
    const dump = JSON.stringify(repo.dump());
    expect(dump.includes("device-aaaaaaaaaaaaaaaa")).toBe(false);
    expect(dump.includes("203.0.113.7")).toBe(false);
    expect(dump.includes(String(MJ.lat))).toBe(false);
  });
});

describe("votes", () => {
  it("two Cleared votes clear a report", async () => {
    const id = ((await handleCreateReport(body(), ctx)).json as { id: string }).id;
    await handleVote(id, { deviceId: "device-cccccccccccccccc", vote: "cleared" }, { ...ctx, ip: "192.0.2.10", now: NOW + 60_000 });
    const res = await handleVote(id, { deviceId: "device-dddddddddddddddd", vote: "cleared" }, { ...ctx, ip: "192.0.2.11", now: NOW + 120_000 });
    expect(res.status).toBe(200);
    expect((await repo.getReport(id))!.status).toBe("cleared");
  });
  it("unknown report is 404, bad vote is 400", async () => {
    expect((await handleVote("nope", { deviceId: "device-cccccccccccccccc", vote: "still" }, ctx)).status).toBe(404);
    const id = ((await handleCreateReport(body(), ctx)).json as { id: string }).id;
    expect((await handleVote(id, { deviceId: "device-cccccccccccccccc", vote: "boo" }, ctx)).status).toBe(400);
  });
});

describe("review fixes", () => {
  const create = async (over: Record<string, unknown> = {}) => ((await handleCreateReport(body({ note: "rude words", ...over }), ctx)).json as { id: string }).id;
  const vote = (id: string, dev: string, v: string, over: Partial<HandlerCtx> = {}) => handleVote(id, { deviceId: dev.padEnd(20, "x"), vote: v }, { ...ctx, now: NOW + 60_000, ...over });

  it("votes need the bot check", async () => {
    const id = await create();
    expect((await vote(id, "device-b", "still", { verify: async () => false })).status).toBe(403);
  });
  it("one network address can't flood votes on a report", async () => {
    const id = await create({ deviceId: "device-zzzzzzzzzzzzzzzz" });
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await vote(id, `device-${i}`, "still", { ip: "198.51.100.9" })).status);
    // 5 per network per report, so riders sharing WiFi or a carrier's address aren't blocked.
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await repo.getReport(id))!.status).not.toBe("hidden");
  });
  it("the same choice again from the same phone changes nothing and doesn't use up the network's votes", async () => {
    const id = await create({ deviceId: "device-zzzzzzzzzzzzzzzz" });
    const net9 = { ip: "198.51.100.9" };
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await vote(id, "device-same", "still", net9)).status);
    for (let i = 0; i < 4; i++) codes.push((await vote(id, `device-o${i}`, "still", net9)).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 200, 200, 200]);
    expect((await repo.getReport(id))!.stillCount).toBe(5);
  });
  it("a Still there from the reporter's own network doesn't confirm", async () => {
    const id = await create();
    await vote(id, "device-sockpuppet", "still");
    expect((await repo.getReport(id))!.status).toBe("unconfirmed");
  });
  it("hiding a report also removes its note", async () => {
    const id = await create();
    for (const [i, ip] of ["198.51.100.1", "198.51.100.2", "198.51.100.3"].entries()) await vote(id, `device-f${i}`, "flag", { ip });
    const r = (await repo.getReport(id))!;
    expect(r.status).toBe("hidden");
    expect(r.note).toBeNull();
  });
  it("refuses to store anything without a proper HASH_SALT", async () => {
    delete process.env.HASH_SALT;
    expect((await handleCreateReport(body(), ctx)).status).toBe(503);
  });
  it("answers 503 when the database fails", async () => {
    const broken = new Proxy(repo, { get: (t, k) => (typeof (t as never)[k] === "function" ? async () => { throw new Error("down"); } : (t as never)[k]) });
    expect((await handleCreateReport(body(), { ...ctx, repo: broken })).status).toBe(503);
  });
});
