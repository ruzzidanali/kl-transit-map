import { describe, expect, it } from "vitest";
import { pruneVotes, rememberVote, voteErrorKey, waitForToken } from "@/lib/reports/votes";

const H = 3600_000;

describe("votes remembered on this phone", () => {
  it("remembers the latest choice per report", () => {
    let v = rememberVote({}, "r1", "still", 1000);
    v = rememberVote(v, "r2", "flag", 2000);
    v = rememberVote(v, "r1", "cleared", 3000);
    expect(v).toEqual({ r1: { v: "cleared", at: 3000 }, r2: { v: "flag", at: 2000 } });
  });
  it("forgets votes older than a day (reports are gone by then) and keeps at most 200", () => {
    const now = 100 * H;
    expect(pruneVotes({ old: { v: "still", at: now - 25 * H }, fresh: { v: "cleared", at: now - H } }, now)).toEqual({ fresh: { v: "cleared", at: now - H } });
    let many = {};
    for (let i = 0; i < 250; i++) many = rememberVote(many, `r${i}`, "still", now - i);
    const kept = pruneVotes(many, now);
    expect(Object.keys(kept)).toHaveLength(200);
    expect("r0" in kept).toBe(true);
    expect("r249" in kept).toBe(false);
  });
  it("drops anything malformed read back from storage", () => {
    expect(pruneVotes({ a: { v: "nope", at: 5 }, b: "x", c: { v: "still", at: "soon" }, d: { v: "flag", at: 5 } } as never, 10)).toEqual({ d: { v: "flag", at: 5 } });
    expect(pruneVotes(null as never, 10)).toEqual({});
  });
});

describe("why a vote failed, in words a rider understands", () => {
  it("names the real reason", () => {
    expect(voteErrorKey({ status: 429 })).toBe("vote.limit");
    expect(voteErrorKey({ status: 403, error: "bot" })).toBe("vote.bot");
    expect(voteErrorKey({ status: 503 })).toBe("reports.unavailable");
    expect(voteErrorKey({ status: 404 })).toBe("vote.gone");
    expect(voteErrorKey({ status: 500 })).toBe("vote.failed");
  });
  it("only blames the connection when the request never reached us", () => {
    expect(voteErrorKey({ status: 0 })).toBe("report.failed");
  });
});

describe("waiting for the bot check", () => {
  it("returns the token as soon as it is there", async () => {
    let tok: string | undefined;
    setTimeout(() => (tok = "t1"), 30);
    expect(await waitForToken(() => tok, 1000, 10)).toBe("t1");
  });
  it("gives up after the time limit", async () => {
    const t0 = Date.now();
    expect(await waitForToken(() => undefined, 60, 10)).toBeUndefined();
    expect(Date.now() - t0).toBeGreaterThanOrEqual(50);
  });
  it("does not wait at all when the token is already ready", async () => {
    expect(await waitForToken(() => "ready", 1000, 10)).toBe("ready");
  });
});
