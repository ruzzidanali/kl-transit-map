import { describe, expect, it } from "vitest";
import { clearSaved, loadSaved, saveSaved } from "@/lib/store";

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}
const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } } as unknown as Storage;

describe("phone-only store", () => {
  it("remembers that the first-time card was closed, and defaults to not closed", () => {
    const st = memStorage();
    const s = loadSaved(st);
    expect(s.firstTimeDismissed).toBe(false);
    s.firstTimeDismissed = true;
    saveSaved(s, st);
    expect(loadSaved(st).firstTimeDismissed).toBe(true);
  });
  it("round-trips what was saved", () => {
    const st = memStorage();
    const s = loadSaved(st);
    s.savedTrips.push({ label: "Work", from: "kajang", to: "klcc" });
    s.lang = "ms";
    expect(saveSaved(s, st)).toBe(true);
    const back = loadSaved(st);
    expect(back.savedTrips).toEqual([{ label: "Work", from: "kajang", to: "klcc" }]);
    expect(back.lang).toBe("ms");
    expect(back.deviceId).toBe(s.deviceId);
  });
  it("gives defaults with a device id when the data is corrupt", () => {
    const st = memStorage();
    st.setItem("kl-transit:v1", "{nope");
    const s = loadSaved(st);
    expect(s.savedTrips).toEqual([]);
    expect(s.deviceId).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("never throws when storage is blocked", () => {
    const s = loadSaved(broken);
    expect(s.following).toEqual({ stations: [], lines: [] });
    expect(saveSaved(s, broken)).toBe(false);
    expect(() => clearSaved(broken)).not.toThrow();
  });
  it("clears the key", () => {
    const st = memStorage();
    saveSaved(loadSaved(st), st);
    clearSaved(st);
    expect(st.getItem("kl-transit:v1")).toBeNull();
  });
  it("keeps the votes this phone made, and drops broken ones", () => {
    const st = memStorage();
    const s = loadSaved(st);
    s.votes = { r1: { v: "still", at: Date.now() } };
    saveSaved(s, st);
    expect(loadSaved(st).votes).toEqual(s.votes);
    st.setItem("kl-transit:v1", JSON.stringify({ ...s, votes: { r1: { v: "bad", at: 1 } } }));
    expect(loadSaved(st).votes).toEqual({});
  });
});
