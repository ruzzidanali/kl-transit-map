// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ReportSheet } from "@/components/ReportSheet";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import type { ReportsClient } from "@/lib/reports/client";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
afterEach(cleanup);

const client: ReportsClient = { available: true, list: async () => [], subscribe: () => () => {}, create: vi.fn(async () => ({ ok: true, status: 201 })), vote: async () => ({ ok: true, status: 200 }) };

describe("ReportSheet", () => {
  it("explains when location is denied and sends nothing", async () => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: (_ok: unknown, err: (e: { code: number }) => void) => err({ code: 1 }) },
    });
    render(<ReportSheet net={net} stationId="masjid-jamek" deviceId="device-aaaaaaaaaaaaaaaa" client={client} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Packed/ }));
    fireEvent.click(screen.getByRole("button", { name: /Send report/ }));
    await waitFor(() => expect(screen.getByText(/need your location/i)).toBeTruthy());
    expect(client.create).not.toHaveBeenCalled();
  });
});
