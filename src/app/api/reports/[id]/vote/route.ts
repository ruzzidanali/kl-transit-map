import { NextResponse } from "next/server";
import { verifyTurnstile } from "@/server/checks";
import { handleVote } from "@/server/handlers";
import { clientIp, readJson, serverNetwork } from "@/server/request";
import { getRepo } from "@/server/supabaseRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await handleVote(id, await readJson(req), { repo: getRepo(), ip: clientIp(req.headers), now: Date.now(), net: await serverNetwork(), verify: verifyTurnstile });
  return NextResponse.json(res.json, { status: res.status });
}
