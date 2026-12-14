// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AlertBanner } from "@/components/AlertBanner";
import type { Report } from "@/lib/reports/status";

afterEach(cleanup);
const NOW = Date.now();
const report: Report = { id: "1", stationId: "putrajaya-sentral", lineId: null, kind: "packed", note: null, source: "rider", sourceUrl: null, createdAt: NOW, lastSeenAt: NOW, status: "confirmed", stillCount: 2, clearedCount: 0, flagCount: 0 };

describe("AlertBanner", () => {
  it("names the station, counts riders and offers Re-plan", () => {
    const onReplan = vi.fn();
    render(<AlertBanner report={report} place="Putrajaya Sentral" onReplan={onReplan} onVote={() => {}} onDismiss={() => {}} />);
    expect(screen.getByText(/Putrajaya Sentral/)).toBeTruthy();
    expect(screen.getByText(/3 riders/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Re-plan/ }));
    expect(onReplan).toHaveBeenCalled();
  });
});
