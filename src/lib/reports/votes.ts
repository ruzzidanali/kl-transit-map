import type { DictKey } from "@/i18n/en";
import { RETAIN_HOURS } from "./rules";

export type VoteChoice = "still" | "cleared" | "flag";
/** Votes this phone made, kept on the phone only, so a reopened app still shows what you said. */
export type MyVotes = Record<string, { v: VoteChoice; at: number }>;

const MAX_KEPT = 200;
const CHOICES: readonly string[] = ["still", "cleared", "flag"];

export function rememberVote(votes: MyVotes, id: string, v: VoteChoice, now: number): MyVotes {
  return { ...votes, [id]: { v, at: now } };
}

/** Drops broken entries and votes older than a report can live; keeps the newest 200. */
export function pruneVotes(votes: MyVotes | null | undefined, now: number): MyVotes {
  if (!votes || typeof votes !== "object") return {};
  const ok = Object.entries(votes).filter(
    ([, x]) => !!x && typeof x === "object" && CHOICES.includes((x as { v: unknown }).v as string) && typeof x.at === "number" && now - x.at <= RETAIN_HOURS * 3600_000,
  );
  ok.sort((a, b) => b[1].at - a[1].at);
  return Object.fromEntries(ok.slice(0, MAX_KEPT).map(([id, x]) => [id, { v: x.v, at: x.at }]));
}

/** Why a vote was refused. "Check your connection" only when the request never reached the server. */
export function voteErrorKey(res: { status: number; error?: string }): DictKey {
  if (res.status === 0) return "report.failed";
  if (res.status === 429) return "vote.limit";
  if (res.status === 403) return "vote.bot";
  if (res.status === 503) return "reports.unavailable";
  if (res.status === 404) return "vote.gone";
  return "vote.failed";
}

/** The invisible bot check needs a moment after the app opens; wait for its token rather than sending without one. */
export async function waitForToken(get: () => string | undefined, maxMs = 5000, stepMs = 100): Promise<string | undefined> {
  const end = Date.now() + maxMs;
  for (;;) {
    const tok = get();
    if (tok || Date.now() >= end) return tok;
    await new Promise((r) => setTimeout(r, stepMs));
  }
}
