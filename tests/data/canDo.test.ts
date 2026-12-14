import { describe, expect, it } from "vitest";
import { CAN, CANNOT } from "@/data/canDo";

describe("can-do copy", () => {
  it("says exactly what is used and what is never touched, in both languages", () => {
    const en = [...CAN, ...CANNOT].map((x) => x.en).join(" ");
    for (const s of ["Location: once, only when you press Send", "rounded to about 100 m", "Notifications: only if you turn them on", "on this phone only", "No access to your photos, camera, microphone, contacts, passwords or other apps", "No sign-in, no ads, no tracking cookies, no analytics"])
      expect(en).toContain(s);
    for (const x of [...CAN, ...CANNOT]) expect(x.ms.trim().length).toBeGreaterThan(10);
  });
});
