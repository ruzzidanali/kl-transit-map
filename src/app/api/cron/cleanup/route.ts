import { NextResponse } from "next/server";
import { RETAIN_HOURS } from "@/lib/reports/rules";
import { cronAllowed } from "@/server/request";
import { getRepo } from "@/server/supabaseRepo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Daily: delete reports (and, by cascade, their devices and votes) older than 24 hours. */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const repo = getRepo();
  if (!repo) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const deleted = await repo.deleteOlderThan(Date.now() - RETAIN_HOURS * 3_600_000);
  return NextResponse.json({ deleted });
}
