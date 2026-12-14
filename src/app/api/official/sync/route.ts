import { NextResponse } from "next/server";
import { syncOfficial } from "@/server/official";
import { cronAllowed, serverNetwork } from "@/server/request";
import { getPushRepo, getRepo } from "@/server/supabaseRepo";
import { getSender } from "@/server/webPush";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Called every 5 minutes by the GitHub Actions schedule. Does nothing unless X_BEARER_TOKEN is set. */
export async function POST(req: Request) {
  if (!cronAllowed(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const repo = getRepo();
  if (!repo) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  try {
    const res = await syncOfficial({ repo, net: await serverNetwork(), token: process.env.X_BEARER_TOKEN, fetchFn: fetch, now: Date.now(), push: await (async () => { const r = getPushRepo(); return r ? { repo: r, send: await getSender() } : undefined; })() });
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 502 });
  }
}
