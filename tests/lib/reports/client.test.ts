import { describe, expect, it } from "vitest";
import { createReportsClient, rowToReport } from "@/lib/reports/client";

describe("reports client", () => {
  it("is offline when Supabase is not configured", async () => {
    const c = createReportsClient(undefined);
    expect(c.available).toBe(false);
    expect(await c.list()).toEqual([]);
    const stop = c.subscribe(() => {});
    expect(typeof stop).toBe("function");
    expect((await c.create({})).status).toBe(503);
    expect(createReportsClient({ url: "https://x.supabase.co" }).available).toBe(false);
  });
  it("maps database rows to reports", () => {
    expect(
      rowToReport({
        id: "a", station_id: "kl-sentral", line_id: "KJ", kind: "packed", note: null, source: "rider", source_url: null,
        created_at: "2026-12-09T02:00:00.000Z", last_seen_at: "2026-12-09T02:05:00.000Z", status: "confirmed",
        still_count: 2, cleared_count: 0, flag_count: 0,
      }),
    ).toEqual({
      id: "a", stationId: "kl-sentral", lineId: "KJ", kind: "packed", note: null, source: "rider", sourceUrl: null,
      createdAt: Date.UTC(2026, 11, 9, 2, 0), lastSeenAt: Date.UTC(2026, 11, 9, 2, 5), status: "confirmed",
      stillCount: 2, clearedCount: 0, flagCount: 0,
    });
  });
});
