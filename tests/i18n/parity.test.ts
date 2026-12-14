import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { ms } from "@/i18n/ms";
import { pickLang } from "@/i18n/pick";

describe("dictionaries", () => {
  it("have the same keys and no empty values", () => {
    expect(Object.keys(ms).sort()).toEqual(Object.keys(en).sort());
    for (const v of [...Object.values(en), ...Object.values(ms)]) expect(v.trim().length).toBeGreaterThan(0);
  });
  it("pick the language", () => {
    expect(pickLang(null, "ms-MY")).toBe("ms");
    expect(pickLang(null, "en-US")).toBe("en");
    expect(pickLang("en", "ms")).toBe("en");
  });
});
