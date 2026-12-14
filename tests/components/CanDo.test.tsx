// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CanDoList } from "@/components/CanDo";

afterEach(cleanup);

describe("What this app can and can't do", () => {
  it("lists exactly what the app uses, and what it can't touch", () => {
    render(<CanDoList lang="en" />);
    expect(screen.getByText(/Location: once, only when you press Send/)).toBeTruthy();
    expect(screen.getByText(/Notifications: only if you turn them on/)).toBeTruthy();
    expect(screen.getByText(/No access to your photos, camera, microphone, contacts, passwords or other apps/)).toBeTruthy();
    expect(screen.getByText(/No sign-in, no ads, no tracking cookies, no analytics/)).toBeTruthy();
  });
});
