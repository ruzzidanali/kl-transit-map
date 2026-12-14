import { describe, expect, it } from "vitest";
import { firstLastTrains } from "@/lib/firstLast";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));

describe("first and last trains", () => {
  it("covers every line in both directions", () => {
    const rows = firstLastTrains(net, "MonFri");
    expect(rows).toHaveLength(net.lines.length * 2);
    for (const r of rows) expect(r.first).toBeLessThan(r.last);
  });
  it("Kelana Jaya Line runs from before 06:30 to after 23:00 on weekdays", () => {
    for (const r of firstLastTrains(net, "MonFri").filter((x) => x.lineId === "KJ")) {
      expect(r.first).toBeLessThan(6.5 * 3600);
      expect(r.last).toBeGreaterThan(23 * 3600);
    }
  });
});
