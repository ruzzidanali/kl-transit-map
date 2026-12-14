// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StationSearch } from "@/components/StationSearch";
import { parseFeed } from "@/lib/gtfs/parse";
import { buildNetwork } from "@/lib/network";
import { bundledFiles } from "../helpers";

const net = buildNetwork(parseFeed(bundledFiles()));
afterEach(cleanup);

describe("StationSearch", () => {
  it("lists matching stations as the user types", () => {
    render(<StationSearch net={net} label="From" value={null} onChange={() => {}} />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "sentral" } });
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options[0]).toContain("KL Sentral");
  });

  it("chooses the highlighted station with Enter", () => {
    const onChange = vi.fn();
    render(<StationSearch net={net} label="To" value={null} onChange={onChange} />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "klcc" } });
    fireEvent.keyDown(input, { key: "Enter" });
    const chosen = net.stations.find((s) => s.id === onChange.mock.calls[0][0]);
    expect(chosen?.name).toBe("KLCC");
  });

  it("shows the chosen station's name when not focused", () => {
    const id = net.stations.find((s) => s.name === "Titiwangsa")!.id;
    render(<StationSearch net={net} label="From" value={id} onChange={() => {}} />);
    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("Titiwangsa");
  });
});
