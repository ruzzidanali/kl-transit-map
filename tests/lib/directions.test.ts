import { describe, expect, it } from "vitest";
import { directionLinks, isIOS } from "@/lib/directions";

const p = { lat: 3.134, lon: 101.686 };

describe("directionLinks", () => {
  it("builds Google Maps and Apple Maps walking links and a Waze driving link", () => {
    const links = directionLinks(p, false);
    expect(links.map((l) => l.app)).toEqual(["google", "apple", "waze"]);
    expect(links[0]).toEqual({ app: "google", mode: "walk", url: "https://www.google.com/maps/dir/?api=1&destination=3.134,101.686&travelmode=walking" });
    expect(links[1]).toEqual({ app: "apple", mode: "walk", url: "https://maps.apple.com/?daddr=3.134,101.686&dirflg=w" });
    expect(links[2]).toEqual({ app: "waze", mode: "drive", url: "https://waze.com/ul?ll=3.134,101.686&navigate=yes" });
  });
  it("lists Apple Maps first on iPhone and iPad", () => {
    expect(directionLinks(p, true).map((l) => l.app)).toEqual(["apple", "google", "waze"]);
  });
});

describe("isIOS", () => {
  it("knows iPhones, and iPads that say they're a Mac", () => {
    expect(isIOS("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", 5)).toBe(true);
    expect(isIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", 0)).toBe(false);
    expect(isIOS("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36", 5)).toBe(false);
  });
});
