import { describe, expect, it, vi } from "vitest";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { MemoryRepo } from "@/server/memoryRepo";
import { matchPost, syncOfficial } from "@/server/official";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));

describe("matching official posts", () => {
  it("finds the line, station and kind in a BM post", () => {
    expect(matchPost("Gangguan perkhidmatan LRT Laluan Kelana Jaya di stesen Masjid Jamek", net)).toEqual({ lineId: "KJ", stationId: "masjid-jamek", kind: "delayed" });
  });
  it("ignores posts about nothing on the network", () => {
    expect(matchPost("Selamat Hari Raya!", net)).toBeNull();
  });
  it("a line-wide suspension has no station", () => {
    expect(matchPost("MRT Kajang Line service suspended", net)).toEqual({ lineId: "KGL", stationId: null, kind: "closed" });
  });
  it("does not mistake Kajang station for the line when the line is named", () => {
    expect(matchPost("Delay on the Kajang Line near Kajang station", net)?.stationId).toBe("kajang");
  });
});

describe("syncOfficial", () => {
  it("does nothing without a token", async () => {
    const fetchFn = vi.fn();
    expect(await syncOfficial({ repo: new MemoryRepo(), net, token: undefined, fetchFn: fetchFn as unknown as typeof fetch, now: Date.now() })).toEqual({ added: 0 });
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it("stores matching posts as confirmed official reports and remembers the newest id", async () => {
    const repo = new MemoryRepo();
    const fetchFn = (async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes("/by/username/")
          ? { data: { id: "42" } }
          : { data: [{ id: "9", text: "LRT Laluan Kelana Jaya: gangguan di Masjid Jamek" }, { id: "8", text: "Selamat pagi!" }], meta: { newest_id: "9" } },
    })) as unknown as typeof fetch;
    const res = await syncOfficial({ repo, net, token: "t", fetchFn, now: Date.UTC(2026, 11, 9, 2) });
    expect(res.added).toBe(1);
    const stored = repo.dump().reports;
    expect(stored[0]).toMatchObject({ source: "official", status: "confirmed", stationId: "masjid-jamek", lineId: "KJ", sourceUrl: "https://x.com/MyRapidKL/status/9" });
    expect(await repo.getMeta("x_since_id")).toBe("9");
  });
});
