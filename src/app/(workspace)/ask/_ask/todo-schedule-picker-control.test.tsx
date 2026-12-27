// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TodoSchedulePicker } from "@/app/(workspace)/ask/_ask/todo-schedule-picker";
import {
  calendarDateToIso,
  PLANNING_DATE_PRESETS,
  type TodoWindow,
} from "@/features/tasks/client/ai-composer";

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

describe("TodoSchedulePicker controlled open", () => {
  it("opens externally and preserves Cancel, close, Apply, and trigger focus", async () => {
    const value: TodoWindow = { date: "2026-12-27", endDate: "2027-01-02" };
    const onValueChange = vi.fn();
    const onOpenChange = vi.fn();

    function ControlledPicker() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open schedule from tray
          </button>
          <TodoSchedulePicker
            value={value}
            onValueChange={onValueChange}
            open={open}
            onOpenChange={(nextOpen) => {
              onOpenChange(nextOpen);
              setOpen(nextOpen);
            }}
          />
        </>
      );
    }

    render(<ControlledPicker />);
    const trigger = screen.getByRole("button", {
      name: "Change task schedule, 27 Dec – 2 Jan",
    });
    fireEvent.click(screen.getByRole("button", { name: "Open schedule from tray" }));
    const dialog = await screen.findByRole("dialog", { name: "Schedule task" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(within(dialog).getByRole("button", { name: "Next 7 days" }));
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Schedule task" })).not.toBeInTheDocument(),
    );

    fireEvent.click(trigger);
    const reopened = await screen.findByRole("dialog", { name: "Schedule task" });
    expect(within(reopened).getByText("27 Dec 2026")).toBeInTheDocument();
    expect(within(reopened).getByText("2 Jan 2027")).toBeInTheDocument();
    fireEvent.click(within(reopened).getByRole("button", { name: "Close schedule" }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger).toHaveFocus();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Schedule task" })).not.toBeInTheDocument(),
    );

    fireEvent.click(trigger);
    const applying = await screen.findByRole("dialog", { name: "Schedule task" });
    fireEvent.click(within(applying).getByRole("button", { name: "Next 7 days" }));
    const nextSevenDays = PLANNING_DATE_PRESETS.find(
      (preset) => preset.label === "Next 7 days",
    )!.range(new Date());
    fireEvent.click(within(applying).getByRole("button", { name: "Apply" }));
    expect(onValueChange).toHaveBeenCalledOnce();
    expect(onValueChange).toHaveBeenCalledWith({
      date: calendarDateToIso(nextSevenDays.start),
      endDate: calendarDateToIso(nextSevenDays.end),
    });
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(trigger).toHaveFocus();
  });

  it("returns focus to the real scheduling trigger after external dismissal", async () => {
    function CornerTriggerPicker() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open Plan Todo tool options
          </button>
          <TodoSchedulePicker
            value={{ date: "2026-12-27", endDate: "2027-01-02" }}
            onValueChange={vi.fn()}
            open={open}
            onOpenChange={setOpen}
          />
        </>
      );
    }

    render(<CornerTriggerPicker />);
    const cornerTab = screen.getByRole("button", { name: "Open Plan Todo tool options" });
    const trigger = screen.getByRole("button", {
      name: "Change task schedule, 27 Dec – 2 Jan",
    });
    const openFromCorner = async () => {
      fireEvent.click(cornerTab);
      return screen.findByRole("dialog", { name: "Schedule task" });
    };
    const expectClosed = async () => {
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Schedule task" })).not.toBeInTheDocument(),
      );
    };

    await openFromCorner();
    cornerTab.focus();
    fireEvent.pointerDown(cornerTab);
    await expectClosed();
    // Outside pointer dismissal preserves the actual target's focus.
    expect(cornerTab).toHaveFocus();

    const escaped = await openFromCorner();
    fireEvent.keyDown(escaped, { key: "Escape" });
    await expectClosed();
    await waitFor(() => expect(trigger).toHaveFocus());

    await openFromCorner();
    fireEvent.click(trigger);
    await expectClosed();
  });
});
