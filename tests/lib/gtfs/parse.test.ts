import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/gtfs/csv";
import { parseFeed } from "@/lib/gtfs/parse";
import { bundledFiles } from "../../helpers";

describe("parseCsv", () => {
  it("strips a byte-order mark from the header", () => {
    expect(parseCsv("﻿a,b\n1,2\n")).toEqual([{ a: "1", b: "2" }]);
  });

  it("handles quoted fields with commas and quotes, and CRLF line ends", () => {
    expect(parseCsv('name,x\r\n"Dato\' Keramat, KL",1\r\n"say ""hi""",2\r\n')).toEqual([
      { name: "Dato' Keramat, KL", x: "1" },
      { name: 'say "hi"', x: "2" },
    ]);
  });

  it("skips blank lines", () => {
    expect(parseCsv("a\n1\n\n2\n")).toEqual([{ a: "1" }, { a: "2" }]);
  });
});

describe("parseFeed (bundled Prasarana rail feed)", () => {
  const feed = parseFeed(bundledFiles());

  it("reads the 8 lines with their official colours", () => {
    expect(feed.routes).toHaveLength(8);
    expect(feed.routes.find((r) => r.route_id === "KJ")?.route_color).toBe("D50032");
  });

  it("reads all 187 stops, their timetables and frequencies", () => {
    expect(feed.stops).toHaveLength(187);
    expect(feed.stopTimes.length).toBeGreaterThan(1000);
    expect(feed.frequencies.length).toBeGreaterThan(100);
    expect(feed.trips).toHaveLength(48);
  });

  it("throws a clear error when a required file is missing", () => {
    const files = bundledFiles();
    delete files["stops.txt"];
    expect(() => parseFeed(files)).toThrow(/stops\.txt/);
  });
});
