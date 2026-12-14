import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { parseFeed } from "./gtfs/parse";
import { buildNetwork, type Network } from "./network";

/** Official Rapid KL rail timetable (GTFS) from data.gov.my. */
export const GTFS_URL = "https://api.data.gov.my/gtfs-static/prasarana?category=rapid-rail-kl";

export type Loaded = { network: Network; source: "live" | "bundled" };

/** Files inside a GTFS zip, by name (folders ignored). */
export function unzipFeed(zip: Uint8Array): Record<string, string> {
  const files = unzipSync(zip, { filter: (f) => f.name.endsWith(".txt") && !f.name.startsWith("__MACOSX") });
  return Object.fromEntries(Object.entries(files).map(([name, data]) => [name.split("/").pop()!, strFromU8(data)]));
}

/** A network that looks complete enough to show; anything less and we fall back to the bundled copy. */
export function looksComplete(net: Network): boolean {
  return net.lines.length >= 7 && net.stations.length >= 150 && net.lines.every((l) => l.dirs.every((d) => d.stops.length > 1));
}

async function bundled(): Promise<Network> {
  const dir = path.join(process.cwd(), "data", "gtfs");
  const names = (await readdir(dir)).filter((f) => f.endsWith(".txt"));
  const files = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await readFile(path.join(dir, n), "utf8")] as const)));
  return buildNetwork(parseFeed(files));
}

/**
 * The latest timetable from data.gov.my (refreshed daily), or the copy bundled with the site if the
 * download fails or looks wrong, so the map never goes blank.
 */
export async function loadNetwork(): Promise<Loaded> {
  try {
    const res = await fetch(GTFS_URL, { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`GTFS download failed: ${res.status}`);
    const net = buildNetwork(parseFeed(unzipFeed(new Uint8Array(await res.arrayBuffer()))));
    if (!looksComplete(net)) throw new Error("GTFS download looks incomplete");
    // The hand-made layout needs every station it pins; a renamed station means we use the bundled copy.
    const { layoutFor } = await import("@/data/layout");
    layoutFor(net);
    return { network: net, source: "live" };
  } catch (err) {
    console.warn("Using the bundled timetable:", err instanceof Error ? err.message : err);
    return { network: await bundled(), source: "bundled" };
  }
}
