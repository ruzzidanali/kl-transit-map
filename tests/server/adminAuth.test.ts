import { beforeEach, describe, expect, it } from "vitest";
import { checkPassword, signSession, verifySession } from "@/server/adminAuth";

const T = Date.UTC(2026, 11, 14, 6);
beforeEach(() => {
  process.env.ADMIN_PASSWORD = "correct-horse-battery";
  process.env.HASH_SALT = "test-salt-0123456789abcdef";
});

describe("admin password", () => {
  it("accepts only the exact password", () => {
    expect(checkPassword("correct-horse-battery")).toBe(true);
    expect(checkPassword("correct-horse-batter")).toBe(false);
    expect(checkPassword("")).toBe(false);
  });
  it("refuses everything when no strong password is set", () => {
    delete process.env.ADMIN_PASSWORD;
    expect(checkPassword("")).toBe(false);
    process.env.ADMIN_PASSWORD = "short";
    expect(checkPassword("short")).toBe(false);
  });
});

describe("admin session", () => {
  it("lasts 12 hours", () => {
    const c = signSession(T);
    expect(verifySession(c, T + 60_000)).toBe(true);
    expect(verifySession(c, T + 12 * 3600_000 + 1)).toBe(false);
  });
  it("rejects tampered or missing cookies", () => {
    const c = signSession(T);
    const [exp, sig] = c.split(".");
    expect(verifySession(`${Number(exp) + 999999}.${sig}`, T)).toBe(false);
    expect(verifySession(undefined, T)).toBe(false);
    expect(verifySession("garbage", T)).toBe(false);
  });
  it("logs everyone out when the password changes", () => {
    const c = signSession(T);
    process.env.ADMIN_PASSWORD = "another-long-password";
    expect(verifySession(c, T + 1000)).toBe(false);
  });
});
