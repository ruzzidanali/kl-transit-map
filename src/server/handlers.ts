import type { Network } from "@/lib/network";
import {
  ACTIVE_MIN,
  DEVICE_PER_HOUR,
  DEVICE_STATION_PER_15MIN,
  IP_PER_HOUR,
  REPORT_KINDS,
  MIN_SALT_LENGTH,
  REPORT_RADIUS_M,
  VOTES_PER_IP_PER_HOUR,
  VOTES_PER_IP_PER_REPORT,
} from "@/lib/reports/rules";
import { computeStatus, currentChoiceOf, type Report, type Vote } from "@/lib/reports/status";
import { cleanNote, distanceM, hashId } from "./checks";
import { notify, type SendFn } from "./push";
import type { PushRepo } from "./pushRepo";
import type { ReportsRepo } from "./repo";

export type HandlerCtx = {
  repo: ReportsRepo | null;
  ip: string;
  now: number;
  net: Network;
  verify: (token: string | undefined, ip: string) => Promise<boolean>;
  /** Push alerts; absent or `send: null` when VAPID keys aren't configured. */
  push?: { repo: PushRepo; send: SendFn | null };
};

/** The first time a report becomes confirmed, alert the riders who follow it. Never fails the request. */
export async function pushIfNewlyConfirmed(ctx: HandlerCtx, report: Report, status: Report["status"]) {
  if (status !== "confirmed" || !ctx.repo || !ctx.push?.send) return;
  try {
    if (!(await ctx.repo.markPushed(report.id, ctx.now))) return;
    const fresh = (await ctx.repo.getReport(report.id)) ?? report;
    await notify(fresh, { pushRepo: ctx.push.repo, net: ctx.net, send: ctx.push.send, now: ctx.now });
  } catch {
    // An alert failing must never lose the report or the vote.
  }
}
export type HandlerResult = { status: number; json: unknown };

const MIN = 60_000;
const bad = (error: string): HandlerResult => ({ status: 400, json: { error } });
const isDevice = (v: unknown): v is string => typeof v === "string" && v.length >= 16 && v.length <= 64;

export async function recompute(repo: ReportsRepo, report: Report, now: number) {
  const [votes, reporter] = await Promise.all([repo.votesOf(report.id), repo.reporterOf(report.id)]);
  const fields = computeStatus({ source: report.source, reporter: reporter?.device ?? "", reporterIp: reporter?.ip, createdAt: report.createdAt, votes, moderated: report.moderated }, now);
  // A hidden report keeps no text: phones still receive the row (so it disappears), not the note.
  await repo.updateComputed(report.id, fields.status === "hidden" ? { ...fields, note: null } : fields);
  return fields;
}

const unavailable: HandlerResult = { status: 503, json: { error: "unavailable" } };
/** Without a proper salt, hashed IPs could be reversed: refuse to store anything. */
const saltOk = () => (process.env.HASH_SALT ?? "").length >= MIN_SALT_LENGTH;

/** Database errors become 503 so the app says "unavailable" rather than failing oddly. */
async function guarded(fn: () => Promise<HandlerResult>): Promise<HandlerResult> {
  try {
    return await fn();
  } catch {
    return unavailable;
  }
}

/** POST /api/reports — a rider at a station says what's happening. */
export function handleCreateReport(body: unknown, ctx: HandlerCtx): Promise<HandlerResult> {
  return guarded(() => createReport(body, ctx));
}
export function handleVote(id: string, body: unknown, ctx: HandlerCtx): Promise<HandlerResult> {
  return guarded(() => vote(id, body, ctx));
}

async function createReport(body: unknown, ctx: HandlerCtx): Promise<HandlerResult> {
  const { repo, net, now } = ctx;
  if (!repo || !saltOk()) return unavailable;
  const b = (body ?? {}) as Record<string, unknown>;
  const station = net.stations.find((s) => s.id === b.stationId);
  if (!station) return bad("station");
  if (!REPORT_KINDS.includes(b.kind as Report["kind"])) return bad("kind");
  const kind = b.kind as Report["kind"];
  const lineId = b.lineId == null || b.lineId === "" ? null : String(b.lineId);
  if (lineId && !station.platforms.some((p) => p.lineId === lineId)) return bad("line");
  if (typeof b.lat !== "number" || typeof b.lon !== "number" || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) return bad("location");
  if (!isDevice(b.deviceId)) return bad("device");

  if (!(await ctx.verify(typeof b.turnstileToken === "string" ? b.turnstileToken : undefined, ctx.ip))) return { status: 403, json: { error: "bot" } };
  // The coordinates are only compared here; they are never stored.
  if (distanceM({ lat: b.lat, lon: b.lon }, station) > REPORT_RADIUS_M) return { status: 403, json: { error: "far" } };

  const device = hashId(b.deviceId);
  const ip = hashId(ctx.ip);
  const limited =
    (await repo.countReports({ device, sinceMs: now - 60 * MIN })) >= DEVICE_PER_HOUR ||
    (await repo.countReports({ device, stationId: station.id, sinceMs: now - 15 * MIN })) >= DEVICE_STATION_PER_15MIN ||
    (await repo.countReports({ ip, sinceMs: now - 60 * MIN })) >= IP_PER_HOUR;
  if (limited) return { status: 429, json: { error: "limit" } };

  const dup = await repo.findActiveDuplicate(station.id, lineId, kind, now - ACTIVE_MIN * MIN);
  if (dup) {
    await repo.logContribution(dup.id, station.id, device, ip, now);
    await repo.addVote(dup.id, device, "still", now, ip);
    const fields = await recompute(repo, dup, now);
    await pushIfNewlyConfirmed(ctx, dup, fields.status);
    return { status: 201, json: { id: dup.id, merged: true, status: fields.status } };
  }
  const id = await repo.insertReport(
    { stationId: station.id, lineId, kind, note: cleanNote(b.note), source: "rider", sourceUrl: null, createdAt: now, lastSeenAt: now, status: "unconfirmed", stillCount: 0, clearedCount: 0, flagCount: 0 },
    device,
    ip,
  );
  return { status: 201, json: { id, merged: false, status: "unconfirmed" } };
}

/** POST /api/reports/[id]/vote — Still there, Cleared or Flag. No location needed, but a bot check and limits per network. */
async function vote(id: string, body: unknown, ctx: HandlerCtx): Promise<HandlerResult> {
  const { repo, now } = ctx;
  if (!repo || !saltOk()) return unavailable;
  const b = (body ?? {}) as Record<string, unknown>;
  const kind = b.vote as Vote["vote"];
  if (!["still", "cleared", "flag"].includes(kind)) return bad("vote");
  if (!isDevice(b.deviceId)) return bad("device");
  const report = await repo.getReport(id);
  if (!report) return { status: 404, json: { error: "not found" } };
  if (!(await ctx.verify(typeof b.turnstileToken === "string" ? b.turnstileToken : undefined, ctx.ip))) return { status: 403, json: { error: "bot" } };
  const ip = hashId(ctx.ip);
  const device = hashId(b.deviceId);
  // 1 phone = 1 current vote: the same choice again changes nothing (and costs the network nothing).
  if (kind !== "flag" && currentChoiceOf(await repo.votesOf(id), device) === kind) {
    const { status, stillCount, clearedCount, flagCount, lastSeenAt } = report;
    return { status: 200, json: { id, status, stillCount, clearedCount, flagCount, lastSeenAt } };
  }
  if (
    (await repo.countVotes({ ip, reportId: id, sinceMs: now - 24 * 60 * MIN })) >= VOTES_PER_IP_PER_REPORT ||
    (await repo.countVotes({ ip, sinceMs: now - 60 * MIN })) >= VOTES_PER_IP_PER_HOUR
  )
    return { status: 429, json: { error: "limit" } };
  await repo.addVote(id, device, kind, now, ip);
  const fields = await recompute(repo, report, now);
  await pushIfNewlyConfirmed(ctx, report, fields.status);
  return { status: 200, json: { id, ...fields } };
}
