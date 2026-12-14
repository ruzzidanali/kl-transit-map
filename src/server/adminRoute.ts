import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "./adminAuth";
import { verifyTurnstile } from "./checks";
import type { HandlerCtx } from "./handlers";
import { clientIp, serverNetwork } from "./request";
import { getRepo } from "./supabaseRepo";

export function readCookie(req: Request, name = SESSION_COOKIE): string | undefined {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

export async function adminCtx(req: Request): Promise<HandlerCtx> {
  return { repo: getRepo(), ip: clientIp(req.headers), now: Date.now(), net: await serverNetwork(), verify: verifyTurnstile };
}

/** Admin answers are never cached anywhere. */
export function adminJson(res: { status: number; json: unknown; setCookie?: string }) {
  const out = NextResponse.json(res.json, { status: res.status, headers: { "cache-control": "no-store" } });
  if (res.setCookie) out.headers.append("set-cookie", res.setCookie);
  return out;
}
