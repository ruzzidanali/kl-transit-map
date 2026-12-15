import { describe, expect, it } from "vitest";
import { computeStatus, isActive, type Report } from "@/lib/reports/status";

const T0 = Date.UTC(2026, 11, 9, 0, 0); // 08:00 KL
const min = 60_000;
const base = { source: "rider" as const, reporter: "dev-a", createdAt: T0 };

describe("computeStatus", () => {
  it("a phone has one current vote: its later Cleared replaces its Still there", () => {
    const r = computeStatus({ ...base, votes: [{ device: "dev-b", vote: "still", at: T0 + 2 * min }, { device: "dev-b", vote: "cleared", at: T0 + 3 * min }] }, T0 + 4 * min);
    expect([r.status, r.stillCount, r.clearedCount]).toEqual(["unconfirmed", 0, 1]);
    const back = computeStatus({ ...base, votes: [{ device: "dev-b", vote: "cleared", at: T0 + 2 * min }, { device: "dev-b", vote: "still", at: T0 + 3 * min }] }, T0 + 4 * min);
    expect([back.status, back.stillCount, back.clearedCount]).toEqual(["confirmed", 1, 0]);
  });
  it("a flag stays whatever the phone votes", () => {
    const r = computeStatus({ ...base, votes: [{ device: "dev-b", vote: "flag", at: T0 + min }, { device: "dev-b", vote: "still", at: T0 + 2 * min }] }, T0 + 3 * min);
    expect([r.flagCount, r.stillCount]).toEqual([1, 1]);
  });
  it("one rider is unconfirmed", () => {
    expect(computeStatus({ ...base, votes: [] }, T0 + min).status).toBe("unconfirmed");
  });
  it("a Still there from another device within 15 min confirms", () => {
    const r = computeStatus({ ...base, votes: [{ device: "dev-b", vote: "still", at: T0 + 5 * min }] }, T0 + 6 * min);
    expect(r.status).toBe("confirmed");
    expect(r.stillCount).toBe(1);
    expect(r.lastSeenAt).toBe(T0 + 5 * min);
  });
  it("votes older than 15 min do not count towards confirming", () => {
    const r = computeStatus({ ...base, createdAt: T0 - 30 * min, votes: [{ device: "dev-b", vote: "still", at: T0 - 16 * min }] }, T0);
    expect(r.status).toBe("unconfirmed");
  });
  it("the reporter's own Still there does not confirm", () => {
    expect(computeStatus({ ...base, votes: [{ device: "dev-a", vote: "still", at: T0 + min }] }, T0 + 2 * min).status).toBe("unconfirmed");
  });
  it("2 Cleared beat 1 Still there", () => {
    const votes = [
      { device: "b", vote: "still" as const, at: T0 + min },
      { device: "c", vote: "cleared" as const, at: T0 + 2 * min },
      { device: "d", vote: "cleared" as const, at: T0 + 3 * min },
    ];
    expect(computeStatus({ ...base, votes }, T0 + 4 * min).status).toBe("cleared");
  });
  it("the reporter can clear their own report", () => {
    expect(computeStatus({ ...base, votes: [{ device: "dev-a", vote: "cleared", at: T0 + min }] }, T0 + 2 * min).status).toBe("cleared");
  });
  it("3 flags from different devices hide it", () => {
    const votes = ["x", "y", "z"].map((d) => ({ device: d, vote: "flag" as const, at: T0 + min }));
    const r = computeStatus({ ...base, votes }, T0 + 2 * min);
    expect(r.status).toBe("hidden");
    expect(r.flagCount).toBe(3);
  });
  it("official posts are confirmed", () => {
    expect(computeStatus({ ...base, source: "official", votes: [] }, T0).status).toBe("confirmed");
  });
});

describe("isActive", () => {
  const r = (over: Partial<Report>): Report => ({ id: "1", stationId: "masjid-jamek", lineId: null, kind: "delayed", note: null, source: "rider", sourceUrl: null, createdAt: T0, lastSeenAt: T0, status: "confirmed", stillCount: 1, clearedCount: 0, flagCount: 0, ...over });
  it("rider reports last 30 min", () => {
    expect(isActive(r({}), T0 + 29 * min)).toBe(true);
    expect(isActive(r({}), T0 + 31 * min)).toBe(false);
  });
  it("official reports last 60 min", () => {
    expect(isActive(r({ source: "official" }), T0 + 59 * min)).toBe(true);
  });
  it("cleared and hidden are never active", () => {
    expect(isActive(r({ status: "cleared" }), T0)).toBe(false);
    expect(isActive(r({ status: "hidden" }), T0)).toBe(false);
  });
});

describe("moderated reports", () => {
  it("stay hidden whatever the votes say", () => {
    const votes = [{ device: "b", vote: "still" as const, at: T0 + min, ip: "x" }];
    expect(computeStatus({ ...base, moderated: true, votes }, T0 + 2 * min).status).toBe("hidden");
  });
});
