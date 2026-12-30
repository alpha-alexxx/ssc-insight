// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AnalysisDataPicker } from "@/app/(workspace)/ask/_ask/analysis-data-picker";
import type { MockAnalysisWindow } from "@/features/ai/mock-analysis";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => cleanup());

describe("AnalysisDataPicker", () => {
  it("defaults to Last 20, lists all four windows, commits a pick and returns focus", async () => {
    const onValueChange = vi.fn();
    function Host() {
      const [value, setValue] = React.useState<MockAnalysisWindow>("last-20");
      return (
        <AnalysisDataPicker
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setValue(next);
          }}
        />
      );
    }
    render(<Host />);
    const trigger = screen.getByRole("button", { name: "Change data to analyse, Last 20" });
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Data to analyse" });
    const radios = within(dialog).getAllByRole("radio");
    expect(radios.map((radio) => radio.textContent)).toEqual([
      expect.stringContaining("Last 20"),
      expect.stringContaining("Last 50"),
      expect.stringContaining("Last 100"),
      expect.stringContaining("All mocks"),
    ]);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("aria-checked", "false");
    expect(dialog.textContent).toContain("Active exam and tier only");
    fireEvent.click(radios[1]!);
    expect(onValueChange).toHaveBeenCalledWith("last-50");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Data to analyse" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Change data to analyse, Last 50" })).toHaveFocus();
  });

  it("opens controlled from the tool corner and preserves the choice on Escape and outside dismiss", async () => {
    const onValueChange = vi.fn();
    const onOpenChange = vi.fn();
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open Analyse Mocks tool options
          </button>
          <AnalysisDataPicker
            value="last-20"
            onValueChange={onValueChange}
            open={open}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
          />
        </>
      );
    }
    render(<Host />);
    const corner = screen.getByRole("button", { name: "Open Analyse Mocks tool options" });
    const trigger = screen.getByRole("button", { name: "Change data to analyse, Last 20" });
    fireEvent.click(corner);
    const dialog = await screen.findByRole("dialog", { name: "Data to analyse" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Data to analyse" })).not.toBeInTheDocument(),
    );
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();

    fireEvent.click(corner);
    await screen.findByRole("dialog", { name: "Data to analyse" });
    corner.focus();
    fireEvent.pointerDown(corner);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Data to analyse" })).not.toBeInTheDocument(),
    );
    expect(onValueChange).not.toHaveBeenCalled();
    expect(corner).toHaveFocus();
  });

  it("moves radio focus with arrows, Home and End and disables when busy", async () => {
    render(<AnalysisDataPicker value="last-20" onValueChange={vi.fn()} />);
    const trigger = screen.getByRole("button", { name: "Change data to analyse, Last 20" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Data to analyse" });
    const radios = within(dialog).getAllByRole("radio");
    radios[1]!.focus();
    fireEvent.keyDown(radios[1]!, { key: "ArrowDown" });
    expect(radios[2]).toHaveFocus();
    fireEvent.keyDown(radios[2]!, { key: "End" });
    expect(radios[3]).toHaveFocus();
    fireEvent.keyDown(radios[3]!, { key: "ArrowRight" });
    expect(radios[0]).toHaveFocus();
    fireEvent.keyDown(radios[0]!, { key: "ArrowUp" });
    expect(radios[3]).toHaveFocus();
    fireEvent.keyDown(radios[3]!, { key: "Home" });
    expect(radios[0]).toHaveFocus();
    cleanup();
    render(<AnalysisDataPicker value="last-20" onValueChange={vi.fn()} disabled />);
    expect(screen.getByRole("button", { name: "Change data to analyse, Last 20" })).toBeDisabled();
  });
});
