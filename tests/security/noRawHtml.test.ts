import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const files: string[] = [];
const walk = (d: string) => {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
};
walk(path.join(process.cwd(), "src"));

describe("no raw HTML", () => {
  it("never injects HTML (report notes and other text always render as text)", () => {
    const hits = files.filter((f) => /dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML/.test(fs.readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});
