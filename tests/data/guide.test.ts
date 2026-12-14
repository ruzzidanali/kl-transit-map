import { describe, expect, it } from "vitest";
import { GUIDE } from "@/data/guide";

describe("first-timer guide", () => {
  it("every section has a source and a checked date", () => {
    for (const s of GUIDE) {
      expect(s.sources.length, s.id).toBeGreaterThan(0);
      for (const u of s.sources) expect(u.startsWith("https://"), u).toBe(true);
      expect(s.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it("every section is in both languages", () => {
    for (const s of GUIDE) {
      expect(s.title.ms.length && s.title.en.length, s.id).toBeTruthy();
      for (const p of s.body) expect(p.ms.trim().length > 0 && p.en.trim().length > 0, s.id).toBe(true);
    }
  });
  it("both paths cover paying, passes and the first ride", () => {
    for (const path of ["malaysian", "visitor"] as const) {
      const ids = GUIDE.filter((s) => s.path === path || s.path === "both").map((s) => s.id);
      for (const topic of ["pay", "passes", "first-ride"]) expect(ids.some((id) => id.startsWith(topic)), `${path} ${topic}`).toBe(true);
    }
  });
});
