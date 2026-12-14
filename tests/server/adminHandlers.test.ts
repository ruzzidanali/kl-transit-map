import { beforeEach, describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { signSession } from "@/server/adminAuth";
import { handleAdminAct, handleAdminList, handleLogin } from "@/server/adminHandlers";
import { handleCreateReport, handleVote, type HandlerCtx } from "@/server/handlers";
import { MemoryRepo } from "@/server/memoryRepo";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const MJ = net.stations.find((s) => s.name === "Masjid Jamek")!;
const PS = net.stations.find((s) => s.name === "Pasar Seni")!;
const NOW = Date.UTC(2026, 11, 14, 2);
let repo: MemoryRepo;
let ctx: HandlerCtx;
let cookie: string;
beforeEach(() => {
  process.env.HASH_SALT = "test-salt-0123456789abcdef";
  process.env.ADMIN_PASSWORD = "correct-horse-battery";
  repo = new MemoryRepo();
  ctx = { repo, ip: "203.0.113.7", now: NOW, net, verify: async () => true };
  cookie = signSession(NOW);
});
const report = async (s = MJ, dev = "device-aaaaaaaaaaaaaaaa", ip = "203.0.113.7") =>
  ((await handleCreateReport({ stationId: s.id, kind: "closed", note: "spam text", lat: s.lat, lon: s.lon, deviceId: dev }, { ...ctx, ip })).json as { id: string }).id;

describe("admin login", () => {
  it("sets a cookie on the right password and locks out after 5 failures", async () => {
    const ok = await handleLogin({ password: "correct-horse-battery" }, ctx);
    expect(ok.status).toBe(200);
    expect(ok.setCookie).toContain("HttpOnly");
    expect(ok.setCookie).toContain("SameSite=Strict");
    expect(ok.setCookie).toContain("Secure");
    for (let i = 0; i < 5; i++) expect((await handleLogin({ password: "nope" }, ctx)).status).toBe(401);
    expect((await handleLogin({ password: "correct-horse-battery" }, ctx)).status).toBe(429);
  });
});

describe("admin actions", () => {
  it("need a valid session", async () => {
    expect((await handleAdminList(undefined, ctx)).status).toBe(401);
    expect((await handleAdminAct("x.y", { id: "r1", action: "hide" }, ctx)).status).toBe(401);
  });
  it("a hide sticks even when riders vote again", async () => {
    const id = await report();
    expect((await handleAdminAct(cookie, { id, action: "hide" }, ctx)).status).toBe(200);
    const hidden = (await repo.getReport(id))!;
    expect(hidden.status).toBe("hidden");
    expect(hidden.note).toBeNull();
    await handleVote(id, { deviceId: "device-bbbbbbbbbbbbbbbb", vote: "still" }, { ...ctx, ip: "192.0.2.50", now: NOW + 60_000 });
    expect((await repo.getReport(id))!.status).toBe("hidden");
  });
  it("unhide lets the normal rules decide again", async () => {
    const id = await report();
    await handleAdminAct(cookie, { id, action: "hide" }, ctx);
    await handleAdminAct(cookie, { id, action: "unhide" }, ctx);
    const r = (await repo.getReport(id))!;
    expect(r.moderated).toBe(false);
    expect(r.status).toBe("unconfirmed");
  });
  it("delete removes it", async () => {
    const id = await report();
    await handleAdminAct(cookie, { id, action: "delete" }, ctx);
    expect(await repo.getReport(id)).toBeNull();
  });
  it("hiding a whole network asks for the count first", async () => {
    const a = await report(MJ, "device-aaaaaaaaaaaaaaaa", "198.51.100.1");
    await report(PS, "device-cccccccccccccccc", "198.51.100.1");
    const list = (await handleAdminList(cookie, ctx)).json as { reports: { id: string; networkCount: number }[] };
    expect(list.reports.find((r) => r.id === a)!.networkCount).toBe(2);
    const wrong = await handleAdminAct(cookie, { id: a, action: "hideNetwork", confirmCount: 1 }, ctx);
    expect(wrong.status).toBe(409);
    expect((wrong.json as { count: number }).count).toBe(2);
    const right = await handleAdminAct(cookie, { id: a, action: "hideNetwork", confirmCount: 2 }, ctx);
    expect((right.json as { hidden: number }).hidden).toBe(2);
  });
});

describe("review fixes: admin", () => {
  it("refuses sign-in without a proper HASH_SALT", async () => {
    delete process.env.HASH_SALT;
    expect((await handleLogin({ password: "correct-horse-battery" }, ctx)).status).toBe(503);
  });
  it("forgets failed sign-ins after a day", async () => {
    await handleLogin({ password: "nope" }, ctx);
    expect(await repo.trimLoginFailures(NOW + 2 * 86_400_000)).toBe(1);
  });
});
