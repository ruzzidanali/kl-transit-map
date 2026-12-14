import { checkPassword, SESSION_MS, sessionCookie, signSession, verifySession } from "./adminAuth";
import { hashId } from "./checks";
import { recompute, type HandlerCtx, type HandlerResult } from "./handlers";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const LOGIN_ATTEMPTS = 5;

type AdminResult = HandlerResult & { setCookie?: string };
const unauthorised: AdminResult = { status: 401, json: { error: "unauthorised" } };

/** POST /api/admin/login — 5 wrong tries per network per 15 minutes, then locked. */
export async function handleLogin(body: unknown, ctx: HandlerCtx): Promise<AdminResult> {
  const { repo, now } = ctx;
  if (!repo || !process.env.ADMIN_PASSWORD || (process.env.HASH_SALT ?? "").length < 16) return { status: 503, json: { error: "unavailable" } };
  const ip = hashId(ctx.ip);
  if ((await repo.countLoginFailures(ip, now - 15 * MIN)) >= LOGIN_ATTEMPTS) return { status: 429, json: { error: "locked" } };
  const given = (body as { password?: unknown } | null)?.password;
  if (typeof given !== "string" || !checkPassword(given)) {
    await repo.logLoginFailure(ip, now);
    return unauthorised;
  }
  return { status: 200, json: { ok: true }, setCookie: sessionCookie(signSession(now), SESSION_MS / 1000) };
}

/** GET /api/admin/reports */
export async function handleAdminList(cookie: string | undefined, ctx: HandlerCtx): Promise<AdminResult> {
  if (!verifySession(cookie, ctx.now)) return unauthorised;
  if (!ctx.repo) return { status: 503, json: { error: "unavailable" } };
  return { status: 200, json: { reports: await ctx.repo.listForAdmin(ctx.now - DAY) } };
}

type Act = { id?: unknown; action?: unknown; confirmCount?: unknown };

/** POST /api/admin/act — hide, unhide, delete, or hide everything from one network (after confirming the count). */
export async function handleAdminAct(cookie: string | undefined, body: unknown, ctx: HandlerCtx): Promise<AdminResult> {
  if (!verifySession(cookie, ctx.now)) return unauthorised;
  const { repo, now } = ctx;
  if (!repo) return { status: 503, json: { error: "unavailable" } };
  const b = (body ?? {}) as Act;
  if (typeof b.id !== "string" || !["hide", "unhide", "delete", "hideNetwork"].includes(String(b.action))) return { status: 400, json: { error: "bad request" } };
  const report = await repo.getReport(b.id);
  if (!report) return { status: 404, json: { error: "not found" } };

  if (b.action === "hideNetwork") {
    const ids = await repo.networkReports(b.id, now - DAY);
    if (b.confirmCount !== ids.length) return { status: 409, json: { count: ids.length } };
    for (const id of ids) await repo.moderate(id, "hide");
    return { status: 200, json: { hidden: ids.length } };
  }
  await repo.moderate(b.id, b.action as "hide" | "unhide" | "delete");
  if (b.action === "unhide") {
    const fresh = await repo.getReport(b.id);
    if (fresh) await recompute(repo, fresh, now);
  }
  return { status: 200, json: { ok: true } };
}
