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
  it("downloads JSON, CSV and XLSX templates and copies the AI prompt", async () => {
    const clicked: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:template");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<PlanTemplateActions />);

    // One download at a time: the other buttons are briefly disabled while
    // a file is built (XLSX zips asynchronously).
    const download = async (label: string, expected: number) => {
      fireEvent.click(screen.getByRole("button", { name: label }));
      await waitFor(() => expect(clicked.length).toBe(expected));
    };
    await download("Download the JSON template", 1);
    await download("Download the CSV template", 2);
    await download("Download the XLSX template", 3);

    expect(clicked).toEqual([
      "ssc-schedule-template.json",
      "ssc-schedule-template.csv",
      "ssc-schedule-template.xlsx",
    ]);

    fireEvent.click(screen.getByRole("button", { name: /Copy AI prompt/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const prompt = writeText.mock.calls[0]?.[0] as string;
    expect(prompt).toContain("durationMinutes");
    expect(prompt).toContain("practice");
  });
});
