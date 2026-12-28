// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PromptComposer } from "@/features/ai/client/prompt-composer";
import { TodoSchedulePicker } from "@/app/(workspace)/ask/_ask/todo-schedule-picker";
import type { TodoWindow } from "./ask-tool-panels";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { calendarDateToIso, PLANNING_DATE_PRESETS } from "@/features/tasks/client/ai-composer";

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

describe("Ask Todo scope capsule", () => {
  it("keeps scope and Send independent, and ordinary Chat Send outside the capsule", () => {
    const submit = vi.fn();
    const open = vi.fn();
    const { rerender } = render(
      <ThemeStyleProvider>
        <PromptComposer
          ariaLabel="Ask question"
          value="Keep this ordinary draft"
          onSubmit={submit}
          rightAction={
            <button type="button" onClick={open}>
              Next 7 days
            </button>
          }
        />
      </ThemeStyleProvider>,
    );
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toHaveAttribute("type", "submit");
    expect(send).toHaveClass("size-7");
    fireEvent.click(screen.getByRole("button", { name: "Next 7 days" }));
    expect(open).toHaveBeenCalledOnce();
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Ask question")).toHaveValue("Keep this ordinary draft");
    expect(send.parentElement).toHaveAttribute("data-composer-scope-capsule");
    expect(send.parentElement).toHaveClass("h-9", "p-0.5", "rounded-full");
    const rightGroup = send.parentElement?.parentElement;
    expect(rightGroup).toHaveClass("ml-auto", "shrink-0", "pointer-coarse:gap-4");
    expect(rightGroup).not.toHaveClass("@max-[24.375rem]:basis-full");

    rerender(
      <ThemeStyleProvider>
        <PromptComposer
          ariaLabel="Ask question"
          value="Keep this ordinary draft"
          onSubmit={submit}
        />
      </ThemeStyleProvider>,
    );
    expect(document.querySelector("[data-composer-scope-capsule]")).toBeNull();
    const chatSend = screen.getByRole("button", { name: "Send" });
    expect(chatSend.parentElement).not.toHaveClass("@max-[24.375rem]:basis-full");
    fireEvent.click(chatSend);
    expect(submit).toHaveBeenCalledWith("Keep this ordinary draft");
  });

  it("keeps a disabled selector and embedded Stop while Todo is streaming", () => {
    const submit = vi.fn();
    const stop = vi.fn();
    render(
      <ThemeStyleProvider>
        <PromptComposer
          ariaLabel="Ask question"
          value="Plan five revision todos"
          status="streaming"
          onSubmit={submit}
          onStop={stop}
          rightAction={
            <button type="button" disabled>
              27 Dec – 2 Jan
            </button>
          }
        />
      </ThemeStyleProvider>,
    );
    const stopButton = screen.getByRole("button", { name: "Stop" });
    expect(stopButton.parentElement).toHaveAttribute("data-composer-scope-capsule");
    expect(stopButton).toHaveAttribute("type", "button");
    expect(screen.getByRole("button", { name: "27 Dec – 2 Jan" })).toBeDisabled();
    expect(screen.getByLabelText("Ask question")).toHaveValue("Plan five revision todos");
    fireEvent.click(stopButton);
    expect(stop).toHaveBeenCalledOnce();
    expect(submit).not.toHaveBeenCalled();
  });

  it("cancels native Stop activation before a synchronous transition back to Send", () => {
    function StreamingStopHarness() {
      const [status, setStatus] = React.useState<"streaming" | "ready">("streaming");
      return (
        <ThemeStyleProvider>
          <PromptComposer
            ariaLabel="Ask question"
            value="Preserved after busy"
            status={status}
            onSubmit={vi.fn()}
            onStop={() => setStatus("ready")}
          />
        </ThemeStyleProvider>
      );
    }
    render(<StreamingStopHarness />);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(screen.getByRole("button", { name: "Stop" }), click);
    expect(click.defaultPrevented).toBe(true);
    expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("type", "submit");
    expect(screen.getByLabelText("Ask question")).toHaveValue("Preserved after busy");
  });

  it("gives single-day and range drafts complete accessible labels and only applies confirmed dates", async () => {
    const change = vi.fn();
    const submit = vi.fn();
    const base: TodoWindow = { date: "2026-12-27", endDate: "2027-01-02" };
    const { rerender } = render(
      <form onSubmit={submit}>
        <TodoSchedulePicker value={base} onValueChange={change} />
        <button type="submit">Send</button>
      </form>,
    );
    const ranged = screen.getByRole("button", { name: "Change task schedule, 27 Dec – 2 Jan" });
    expect(ranged).toHaveTextContent("27 Dec–2 Jan");
    rerender(
      <form onSubmit={submit}>
        <TodoSchedulePicker
          value={{ date: "2026-12-27", endDate: "2026-12-27" }}
          onValueChange={change}
        />
        <button type="submit">Send</button>
      </form>,
    );
    const singleDay = screen.getByRole("button", {
      name: "Change task schedule, 27 Dec 2026",
    });
    expect(singleDay).toHaveTextContent("27 Dec 2026");

    const nextSevenDays = PLANNING_DATE_PRESETS.find(
      (preset) => preset.label === "Next 7 days",
    )!.range(new Date());
    fireEvent.click(singleDay);
    fireEvent.click(await screen.findByRole("button", { name: "Next 7 days" }));
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() =>
      expect(change).toHaveBeenCalledWith({
        date: calendarDateToIso(nextSevenDays.start),
        endDate: calendarDateToIso(nextSevenDays.end),
      }),
    );
    expect(submit).not.toHaveBeenCalled();
  });
});
