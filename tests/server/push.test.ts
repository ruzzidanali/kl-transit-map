import { beforeEach, describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import type { Report } from "@/lib/reports/status";
import { handleCreateReport, handleVote, type HandlerCtx } from "@/server/handlers";
import { MemoryRepo } from "@/server/memoryRepo";
import { audience, handleSubscribe, handleUnsubscribe, inQuiet, notify, pushPayload, type PushSub, type SendFn } from "@/server/push";
import { MemoryPushRepo } from "@/server/pushRepo";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const MJ = net.stations.find((s) => s.name === "Masjid Jamek")!;
const NOW = Date.UTC(2026, 11, 14, 2); // 10:00 KL
const report = (over: Partial<Report> = {}): Report => ({ id: "r1", stationId: MJ.id, lineId: "KJ", kind: "closed", note: "<img src=x onerror=alert(1)>", source: "rider", sourceUrl: null, createdAt: NOW, lastSeenAt: NOW, status: "confirmed", stillCount: 1, clearedCount: 0, flagCount: 0, ...over });
const sub = (over: Partial<PushSub> = {}): PushSub => ({ endpoint: "https://push.example/a", p256dh: "k", auth: "a", stations: [MJ.id], lines: [], quiet: null, lang: "en", createdAt: NOW, lastSeenAt: NOW, sentTimes: [], ...over });

describe("quiet hours", () => {
  it("work across midnight", () => {
    expect(inQuiet({ from: 1380, to: 360 }, 120)).toBe(true);
    expect(inQuiet({ from: 1380, to: 360 }, 420)).toBe(false);
    expect(inQuiet({ from: 60, to: 120 }, 90)).toBe(true);
    expect(inQuiet(null, 120)).toBe(false);
  });
});

describe("audience", () => {
  it("follows stations and lines, skips quiet hours and busy subscriptions", () => {
    const subs = [
      sub({ endpoint: "https://p/station" }),
      sub({ endpoint: "https://p/line", stations: [], lines: ["KJ"] }),
      sub({ endpoint: "https://p/other", stations: ["kajang"] }),
      sub({ endpoint: "https://p/quiet", quiet: { from: 540, to: 660 } }), // 09:00–11:00, now is 10:00
      sub({ endpoint: "https://p/busy", sentTimes: Array.from({ length: 6 }, (_, i) => NOW - i * 60_000) }),
    ];
    expect(audience(subs, report(), NOW).map((s) => s.endpoint)).toEqual(["https://p/station", "https://p/line"]);
  });
});

describe("payload", () => {
  it("is plain text and never includes the rider's note", () => {
    const p = pushPayload(report(), MJ.name, "en");
    expect(JSON.stringify(p)).not.toContain("onerror");
    expect(p.title).toContain("Masjid Jamek");
    expect(p.body).toContain("2 riders");
    expect(p.url).toBe(`/?station=${MJ.id}`);
    expect(pushPayload(report({ stationId: null }), "", "ms").url).toBe("/?line=KJ");
  });
});

describe("notify", () => {
  it("drops endpoints that are gone and still reaches everyone else", async () => {
    const repo = new MemoryPushRepo();
    for (const e of ["https://p/1", "https://p/2", "https://p/gone"]) await repo.upsert({ ...sub({ endpoint: e }) }, NOW);
    const send: SendFn = async (s) => ({ statusCode: s.endpoint.endsWith("gone") ? 410 : 201 });
    expect(await notify(report(), { pushRepo: repo, net, send, now: NOW })).toEqual({ sent: 2, removed: 1 });
    expect((await repo.all()).map((s) => s.endpoint).sort()).toEqual(["https://p/1", "https://p/2"]);
  });
  it("sends once per report, when it first becomes confirmed", async () => {
    process.env.HASH_SALT = "test-salt-0123456789abcdef";
    const pushRepo = new MemoryPushRepo();
    await pushRepo.upsert(sub(), NOW);
    let calls = 0;
    const send: SendFn = async () => (calls++, { statusCode: 201 });
    const repo = new MemoryRepo();
    const ctx: HandlerCtx = { repo, ip: "203.0.113.7", now: NOW, net, verify: async () => true, push: { repo: pushRepo, send } };
    const id = ((await handleCreateReport({ stationId: MJ.id, kind: "closed", lat: MJ.lat, lon: MJ.lon, deviceId: "device-aaaaaaaaaaaaaaaa" }, ctx)).json as { id: string }).id;
    expect(calls).toBe(0); // unconfirmed: no push
    await handleVote(id, { deviceId: "device-bbbbbbbbbbbbbbbb", vote: "still" }, { ...ctx, ip: "192.0.2.1", now: NOW + 60_000 });
    await handleVote(id, { deviceId: "device-cccccccccccccccc", vote: "still" }, { ...ctx, ip: "192.0.2.2", now: NOW + 120_000 });
    expect(calls).toBe(1);
  });
});

describe("subscribe", () => {
  const body = (over: Record<string, unknown> = {}) => ({ subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "k", auth: "a" } }, stations: [MJ.id], lines: ["KJ"], quiet: { from: 1380, to: 360 }, lang: "ms", ...over });
  let ctx: Parameters<typeof handleSubscribe>[1];
  let store: MemoryPushRepo;
  beforeEach(() => {
    process.env.HASH_SALT = "test-salt-0123456789abcdef";
    store = new MemoryPushRepo();
    ctx = { pushRepo: store, ip: "203.0.113.7", now: NOW, net, verify: async () => true };
  });
  it("stores the subscription and removes it on unsubscribe", async () => {
    expect((await handleSubscribe(body(), ctx)).status).toBe(200);
    expect((await store.all())[0].stations).toEqual([MJ.id]);
    expect((await handleUnsubscribe({ endpoint: "https://fcm.googleapis.com/fcm/send/x" }, ctx)).status).toBe(200);
    expect(await store.all()).toEqual([]);
  });
  it("rejects non-https endpoints, unknown stations, a failed bot check, and floods", async () => {
    expect((await handleSubscribe(body({ subscription: { endpoint: "http://x", keys: { p256dh: "k", auth: "a" } } }), ctx)).status).toBe(400);
    expect((await handleSubscribe(body({ stations: ["atlantis"] }), ctx)).status).toBe(400);
    expect((await handleSubscribe(body(), { ...ctx, verify: async () => false })).status).toBe(403);
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await handleSubscribe(body({ subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, keys: { p256dh: "k", auth: "a" } } }), ctx)).status;
    expect(last).toBe(429);
  });
  it("a daily re-sync of the same phone isn't refused by the bot check", async () => {
    await handleSubscribe(body(), ctx);
    expect((await handleSubscribe({ ...body(), resync: true }, { ...ctx, verify: async () => false, now: NOW + 86_400_000 })).status).toBe(200);
  });
  it("tells a phone whose alerts expired", async () => {
    expect((await handleSubscribe({ ...body(), resync: true }, ctx)).status).toBe(404);
  });
});

describe("cleanup", () => {
  it("deletes subscriptions unused for 30 days", async () => {
    const repo = new MemoryPushRepo();
    await repo.upsert(sub({ endpoint: "https://p/old" }), NOW - 31 * 86_400_000);
    await repo.upsert(sub({ endpoint: "https://p/new" }), NOW);
    expect(await repo.deleteStale(NOW - 30 * 86_400_000)).toBe(1);
    expect((await repo.all()).map((s) => s.endpoint)).toEqual(["https://p/new"]);
  });
});

describe("review fixes: push", () => {
  let ctx: Parameters<typeof handleSubscribe>[1];
  const body = (endpoint: string) => ({ subscription: { endpoint, keys: { p256dh: "k", auth: "a" } }, stations: [MJ.id], lines: [], quiet: null, lang: "en" });
  beforeEach(() => {
    process.env.HASH_SALT = "test-salt-0123456789abcdef";
    ctx = { pushRepo: new MemoryPushRepo(), ip: "203.0.113.7", now: NOW, net, verify: async () => true };
  });
  it("only accepts real browser push services", async () => {
    expect((await handleSubscribe(body("https://evil.example.com/hook"), ctx)).status).toBe(400);
    expect((await handleSubscribe(body("https://fcm.googleapis.com/fcm/send/abc"), ctx)).status).toBe(200);
    expect((await handleSubscribe(body("https://web.push.apple.com/QGx"), ctx)).status).toBe(200);
    expect((await handleSubscribe(body("https://updates.push.services.mozilla.com/wpush/v2/x"), ctx)).status).toBe(200);
    expect((await handleSubscribe(body("https://wns2-par02p.notify.windows.com/w/?token=x"), ctx)).status).toBe(200);
    expect((await handleSubscribe(body("https://fcm.googleapis.com.evil.com/x"), ctx)).status).toBe(400);
  });
  it("refuses to store anything without a proper HASH_SALT", async () => {
    delete process.env.HASH_SALT;
    expect((await handleSubscribe(body("https://fcm.googleapis.com/fcm/send/abc"), ctx)).status).toBe(503);
  });
});
