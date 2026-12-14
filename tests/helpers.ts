import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/** The bundled GTFS feed, file name → text. */
export function bundledFiles(): Record<string, string> {
  const dir = path.join(__dirname, "..", "data", "gtfs");
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".txt")).map((f) => [f, readFileSync(path.join(dir, f), "utf8")]));
}
