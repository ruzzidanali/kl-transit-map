import { NextResponse } from "next/server";
import { verifyTurnstile } from "@/server/checks";
import { handleUnsubscribe } from "@/server/push";
import { clientIp, readJson, serverNetwork } from "@/server/request";
import { getPushRepo } from "@/server/supabaseRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const res = await handleUnsubscribe(await readJson(req), { pushRepo: getPushRepo(), ip: clientIp(req.headers), now: Date.now(), net: await serverNetwork(), verify: verifyTurnstile });
  return NextResponse.json(res.json, { status: res.status, headers: { "cache-control": "no-store" } });
}
