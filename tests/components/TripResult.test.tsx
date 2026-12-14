// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TripResult } from "@/components/TripResult";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { planTrip } from "@/lib/route";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
const id = (name: string) => net.stations.find((s) => s.name === name)!.id;
// A Wednesday, 10:00 in Kuala Lumpur.
const when = new Date("2026-12-09T02:00:00Z");
afterEach(cleanup);

describe("TripResult", () => {
  it("shows the line, the boarding station and the direction", () => {
    const trip = planTrip(net, id("KL Sentral"), id("KLCC"), when)!;
    render(<TripResult net={net} trip={trip} />);
    expect(screen.getByText(/Kelana Jaya/)).toBeTruthy();
    expect(screen.getByText("Gombak")).toBeTruthy();
    expect(screen.getByText(/no changes/)).toBeTruthy();
  });

  it("shows one card per train and counts the changes", () => {
    const trip = planTrip(net, id("Kajang"), id("Gombak"), when)!;
    render(<TripResult net={net} trip={trip} />);
    const changes = trip.legs.length - 1;
    expect(screen.getByText(new RegExp(changes === 1 ? "1 change" : `${changes} changes`))).toBeTruthy();
    expect(screen.getAllByText(/Board at/)).toHaveLength(trip.legs.length);
  });
});
