// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/components/ui/toast-stack", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { PlanTemplateActions } from "./plan-template-actions";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PlanTemplateActions", () => {
  it("copies the AI prompt for the selected format, with no download buttons", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<PlanTemplateActions />);
    expect(screen.getByRole("radiogroup", { name: "AI prompt format" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Download/i })).toBeNull();

    const copy = async (expected: number) => {
      fireEvent.click(screen.getByRole("button", { name: /Copy AI prompt/i }));
      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(expected));
      return writeText.mock.calls[expected - 1]?.[0] as string;
    };

    // JSON is the default selection.
    const json = await copy(1);
    expect(json).toContain('"days"');
    expect(json).toContain("durationMinutes");

    fireEvent.click(screen.getByRole("radio", { name: "CSV" }));
    const csv = await copy(2);
    expect(csv).toContain("Date,Day,Start time,Duration (min),Title,Kind,Subject,Link,Notes");
    expect(csv).not.toContain('"durationMinutes"');

    fireEvent.click(screen.getByRole("radio", { name: "XLSX" }));
    const xlsx = await copy(3);
    expect(xlsx).toContain('"Schedule"');
    expect(xlsx).not.toContain('"durationMinutes"');
  });
});
