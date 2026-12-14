import { describe, expect, it } from "vitest";
import { decodeHandover, encodeHandover, mergeHandover, platformOf } from "@/lib/install";
import { loadSaved } from "@/lib/store";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

describe("platformOf", () => {
  it("tells iPhone Safari, the installed iPhone app and Android apart", () => {
    expect(platformOf(IPHONE, false)).toBe("ios-safari");
    expect(platformOf(IPHONE, true)).toBe("ios-app");
    expect(platformOf(ANDROID, false)).toBe("android");
    expect(platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", false)).toBe("other");
  });
});

describe("moving saved data into the installed app", () => {
  const data = { savedTrips: [{ label: "Work", from: "kajang", to: "klcc" }], following: { stations: ["masjid-jamek"], lines: ["KJ"] }, lang: "ms" as const };
  it("round-trips through the link fragment", () => {
    const hash = encodeHandover(data);
    expect(hash.startsWith("#import=")).toBe(true);
    expect(decodeHandover(hash)).toEqual(data);
  });
  it("ignores junk and caps sizes", () => {
    expect(decodeHandover("#import=%%%nope")).toBeNull();
    expect(decodeHandover("#other=1")).toBeNull();
    const many = { ...data, savedTrips: Array.from({ length: 25 }, (_, i) => ({ label: `${i}`, from: "a", to: `b${i}` })) };
    expect(decodeHandover(encodeHandover(many))!.savedTrips).toHaveLength(20);
  });
  it("merges without losing or duplicating anything", () => {
    const cur = loadSaved(null);
    cur.following = { stations: ["kl-sentral", "masjid-jamek"], lines: [] };
    cur.savedTrips = [{ label: "Work", from: "kajang", to: "klcc" }];
    const out = mergeHandover(cur, data);
    expect(out.following.stations.sort()).toEqual(["kl-sentral", "masjid-jamek"]);
    expect(out.following.lines).toEqual(["KJ"]);
    expect(out.savedTrips).toHaveLength(1);
    expect(out.lang).toBe("ms");
    expect(out.deviceId).toBe(cur.deviceId);
  });
});
