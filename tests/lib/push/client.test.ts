import { describe, expect, it } from "vitest";
import { alertsMode, needsResync, urlBase64ToUint8Array } from "@/lib/push/client";
import { loadSaved } from "@/lib/store";

describe("alerts mode", () => {
  it("asks iPhone Safari users to install first", () => {
    expect(alertsMode("ios-safari", true, true)).toBe("install-first");
    expect(alertsMode("ios-safari", false, true)).toBe("install-first");
  });
  it("is ready in the installed iPhone app and on Android", () => {
    expect(alertsMode("ios-app", true, true)).toBe("ready");
    expect(alertsMode("android", true, true)).toBe("ready");
  });
  it("says when the browser can't, or when alerts aren't set up", () => {
    expect(alertsMode("android", false, true)).toBe("unsupported");
    expect(alertsMode("android", true, false)).toBe("unavailable");
  });
});

describe("daily re-sync", () => {
  it("happens at most once a day", () => {
    const t = Date.UTC(2026, 11, 14);
    expect(needsResync(t, t + 23 * 3600_000)).toBe(false);
    expect(needsResync(t, t + 25 * 3600_000)).toBe(true);
    expect(needsResync(0, t)).toBe(true);
  });
});

describe("saved data", () => {
  it("older saved data without alerts still loads", () => {
    const st = { getItem: () => JSON.stringify({ v: 1, savedTrips: [], following: { stations: [], lines: [] }, recent: [], lang: null, theme: null, deviceId: "x".repeat(36) }), setItem() {}, removeItem() {} } as unknown as Storage;
    expect(loadSaved(st).alerts).toBeNull();
  });
});

describe("VAPID key", () => {
  it("decodes the base64url public key", () => {
    expect(Array.from(urlBase64ToUint8Array("AQID"))).toEqual([1, 2, 3]);
  });
});
