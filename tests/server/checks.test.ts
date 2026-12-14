import { describe, expect, it } from "vitest";
import { cleanNote, distanceM, hashId, verifyTurnstile } from "@/server/checks";

describe("checks", () => {
  it("measures distance on the ground", () => {
    // KLCC to KL Tower is about 1.3 km.
    expect(Math.abs(distanceM({ lat: 3.1579, lon: 101.7116 }, { lat: 3.1528, lon: 101.7038 }) - 1030)).toBeLessThan(60);
  });
  it("hashes ids so the raw value is not kept", () => {
    process.env.HASH_SALT = "test-salt-0123456789abcdef";
    expect(hashId("abc")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashId("abc")).not.toBe("abc");
    expect(hashId("abc")).toBe(hashId("abc"));
  });
  it("cleans notes", () => {
    expect(cleanNote("see http://x.y now")).toBe("see now");
    expect(cleanNote("a".repeat(200))!.length).toBe(140);
    expect(cleanNote("   ")).toBeNull();
    expect(cleanNote("this is shit")).toBe("this is ••••");
  });
  it("skips the bot check when no secret is set, and asks Cloudflare when it is", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    expect(await verifyTurnstile(undefined, "1.1.1.1")).toBe(true);
    process.env.TURNSTILE_SECRET_KEY = "s";
    const seen: string[] = [];
    const fake = (async (url: string) => {
      seen.push(url);
      return { json: async () => ({ success: false }) };
    }) as unknown as typeof fetch;
    expect(await verifyTurnstile("tok", "1.1.1.1", fake)).toBe(false);
    expect(await verifyTurnstile(undefined, "1.1.1.1", fake)).toBe(false);
    expect(seen[0]).toContain("challenges.cloudflare.com");
    delete process.env.TURNSTILE_SECRET_KEY;
  });
});
