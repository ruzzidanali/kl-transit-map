import { describe, expect, it } from "vitest";
import { roundCoord } from "@/lib/geo";

describe("roundCoord", () => {
  it("keeps 3 decimals (about 110 m)", () => {
    expect(roundCoord(3.149876)).toBe(3.15);
    expect(roundCoord(101.69549)).toBe(101.695);
  });
});
