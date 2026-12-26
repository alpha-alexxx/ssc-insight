// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentComposer, AgentComposerBeam } from "@/components/ui/agent-composer";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { MentionMenu } from "@/components/ui/mention-menu";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { PromptComposer, type PromptComposerCommand } from "./prompt-composer";

let reducedMotion = false;
let phoneLayout = false;

function installBrowserStubs() {
  window.matchMedia = vi.fn((query: string) => ({
    matches:
      query === "(prefers-reduced-motion: reduce)"
        ? reducedMotion
        : query === "(max-width: 639px)"
          ? phoneLayout
          : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  if (!globalThis.CSS?.escape) {
    Object.defineProperty(globalThis, "CSS", {
      configurable: true,
      value: { ...(globalThis.CSS ?? {}), escape: (value: string) => value },
    });
  }
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
}

function renderThemed(ui: React.ReactNode) {
  return render(<ThemeStyleProvider>{ui}</ThemeStyleProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PromptComposer baseline behavior", () => {
  beforeEach(() => {
    reducedMotion = false;
    phoneLayout = false;
    installBrowserStubs();
  });

  it("keeps one field, sends on Enter, and turns Send into Stop while streaming", () => {
    const onSubmit = vi.fn();
    const onStop = vi.fn();
    const { rerender } = renderThemed(
      <PromptComposer onSubmit={onSubmit} onStop={onStop} autoFocus={false} />,
    );

    const fields = screen.getAllByRole("textbox");
    expect(fields).toHaveLength(1);
    const field = fields[0]!;

    fireEvent.change(field, { target: { value: "Review my last mock" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenLastCalledWith("Review my last mock");

    fireEvent.change(field, { target: { value: "Second question" } });
    fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(2);

    rerender(
      <ThemeStyleProvider>
        <PromptComposer onSubmit={onSubmit} onStop={onStop} status="streaming" autoFocus={false} />
      </ThemeStyleProvider>,
    );
    const stop = screen.getByRole("button", { name: "Stop" });
    fireEvent.click(stop);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();

    rerender(
      <ThemeStyleProvider>
        <PromptComposer onSubmit={onSubmit} status="submitted" autoFocus={false} />
      </ThemeStyleProvider>,
    );
    expect(screen.getByRole("button", { name: "Sending" })).toBeDisabled();
  });

  it("does not turn an IME composition Enter into a submission", () => {
    const onSubmit = vi.fn();
    renderThemed(<PromptComposer onSubmit={onSubmit} autoFocus={false} />);
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "नमस्ते" } });
    const composing = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    field.dispatchEvent(composing);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("applies empty and max-length gates, with allowEmpty as an explicit override", () => {
    const { rerender } = renderThemed(
      <PromptComposer onSubmit={vi.fn()} maxLength={4} autoFocus={false} />,
    );
    const send = () => screen.getByRole("button", { name: "Send" });
    expect(send()).toBeDisabled();
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "1234" } });
    expect(send()).toBeEnabled();
    fireEvent.change(field, { target: { value: "12345" } });
    expect(send()).toBeDisabled();

    rerender(
      <ThemeStyleProvider>
        <PromptComposer onSubmit={vi.fn()} allowEmpty autoFocus={false} />
      </ThemeStyleProvider>,
    );
    expect(send()).toBeEnabled();
  });

  it("uses one command surface for / and @, skips disabled options, and restores focus", () => {
    const onSubmit = vi.fn();
    const onPlan = vi.fn();
    const onMock = vi.fn();
    const onOpenCloud = vi.fn();
    const commands: PromptComposerCommand[] = [
      { id: "plan-todo", label: "Plan Todo", description: "Plan dated tasks", onSelect: onPlan },
      {
        id: "locked",
        label: "Locked command",
        description: "Unavailable",
        disabled: true,
        onSelect: vi.fn(),
      },
      { id: "add-mock", label: "Add Mock", description: "Read scorecard", onSelect: onMock },
    ];
    renderThemed(
      <PromptComposer
        commands={commands}
        onOpenCloud={onOpenCloud}
        onSubmit={onSubmit}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");

    fireEvent.change(field, { target: { value: "/", selectionStart: 1 } });
    expect(screen.getByRole("listbox", { name: "Composer tools" })).toBeInTheDocument();
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: /Add Mock/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onMock).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(field).toHaveValue("");

    fireEvent.change(field, { target: { value: "/mock", selectionStart: 5 } });
    expect(screen.getByRole("listbox", { name: "Composer tools" })).toBeInTheDocument();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("listbox", { name: "Composer tools" })).toBeNull();
    expect(field).toHaveFocus();

    fireEvent.change(field, { target: { value: "@", selectionStart: 1 } });
    expect(screen.getByRole("listbox", { name: "Cloud files" })).toBeInTheDocument();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onOpenCloud).toHaveBeenCalledTimes(1);
  });

  it("keeps an unavailable attachment control visible with its reason, or hides it when omitted", () => {
    const { rerender } = renderThemed(
      <PromptComposer
        onSubmit={vi.fn()}
        filesDisabledReason="Plan Todo accepts no files."
        autoFocus={false}
      />,
    );
    expect(
      screen.getByRole("button", {
        name: /Attachments unavailable\. Plan Todo accepts no files\./,
      }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("button", { name: "Add files" })).toBeNull();

    rerender(
      <ThemeStyleProvider>
        <PromptComposer onSubmit={vi.fn()} autoFocus={false} />
      </ThemeStyleProvider>,
    );
    expect(screen.queryByRole("button", { name: /Attachments unavailable/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add files" })).toBeNull();

    const onFilesSelected = vi.fn();
    rerender(
      <ThemeStyleProvider>
        <PromptComposer onSubmit={vi.fn()} onFilesSelected={onFilesSelected} autoFocus={false} />
      </ThemeStyleProvider>,
    );
    expect(screen.getByRole("button", { name: "Add files" })).toBeInTheDocument();
  });

  it("shows Expand only after twenty words and keeps the one writing field", () => {
    const longDraft = Array.from({ length: 21 }, (_, index) => `word${index + 1}`).join(" ");
    renderThemed(
      <PromptComposer
        value={longDraft}
        onValueChange={vi.fn()}
        expandable
        onSubmit={vi.fn()}
        autoFocus={false}
      />,
    );
    const expand = screen.getByRole("button", { name: "Expand prompt editor" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expand);
    expect(screen.getByRole("button", { name: "Collapse prompt editor" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("renders attachments in one focusable, non-wrapping horizontal row", () => {
    renderThemed(
      <PromptComposer
        onSubmit={vi.fn()}
        attachments={
          <>
            <AttachmentChip name="first-image.png" type="image/png" size={1200} />
            <AttachmentChip name="second-image.webp" type="image/webp" size={2400} />
          </>
        }
        autoFocus={false}
      />,
    );
    const row = screen.getByRole("group", {
      name: "Attachments, scroll horizontally for more",
    });
    expect(row).toHaveAttribute("tabindex", "0");
    expect(row.className).toContain("flex-nowrap");
    expect(row.className).toContain("overflow-x-auto");
    expect(within(row).getByText("first-image.png")).toBeInTheDocument();
    expect(within(row).getByText("second-image.webp")).toBeInTheDocument();
    expect(row.querySelectorAll("[data-attachment-row]")).toHaveLength(0);
  });

  it("shows a truthful disabled cloud option and does not submit its trigger", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderThemed(
      <PromptComposer
        ariaLabel="Message"
        onSubmit={onSubmit}
        onFilesSelected={vi.fn()}
        cloudDisabledReason="Cloud storage is not configured"
        autoFocus={false}
      />,
    );
    const message = screen.getByRole("textbox", { name: "Message" });

    await user.type(message, "@");
    const cloud = screen.getByRole("option", { name: /Cloud Files/ });
    expect(cloud).toBeDisabled();
    expect(cloud).toHaveTextContent("Cloud storage is not configured");

    await user.keyboard("{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(message).toHaveValue("@");

    await user.click(screen.getByRole("button", { name: "Add files" }));
    const menu = screen.getByRole("menu", { name: "Add files" });
    expect(screen.getByRole("menuitem", { name: /Cloud Storage/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(menu).toHaveTextContent("Cloud storage is not configured");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("invokes a pointer command choice without autonomously submitting", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onSelectTodo = vi.fn();
    const onSelectMock = vi.fn();
    renderThemed(
      <PromptComposer
        ariaLabel="Message"
        defaultValue="Keep this draft"
        onSubmit={onSubmit}
        commands={[
          {
            id: "plan-todo",
            label: "Plan Todo",
            description: "Turn a prompt into tasks.",
            onSelect: onSelectTodo,
          },
          {
            id: "add-mock",
            label: "Add Mock",
            description: "Draft a mock from a scorecard.",
            onSelect: onSelectMock,
          },
        ]}
        autoFocus={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Open tools" }));
    await user.click(screen.getByRole("menuitem", { name: /Plan Todo/ }));

    expect(onSelectTodo).toHaveBeenCalledTimes(1);
    expect(onSelectMock).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Keep this draft");
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveFocus();
  });

  it("removes a context chip through its callback without submitting", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onRemove = vi.fn();
    renderThemed(
      <PromptComposer
        ariaLabel="Message"
        defaultValue="Keep this draft"
        onSubmit={onSubmit}
        contextChip={{ id: "plan-todo", label: "Plan Todo", onRemove }}
        autoFocus={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Remove Plan Todo" }));

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("Keep this draft");
  });

  it("renders real ready, uploading, and error attachment chips with their actions", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onRetry = vi.fn();
    const onSubmit = vi.fn();
    renderThemed(
      <PromptComposer
        ariaLabel="Message"
        onSubmit={onSubmit}
        attachments={
          <>
            <AttachmentChip name="ready.png" size={2048} status="ready" onRemove={onRemove} />
            <AttachmentChip name="upload.webp" status="uploading" progress={0.42} />
            <AttachmentChip
              name="failed.png"
              status="error"
              error="Storage rejected the file"
              onRetry={onRetry}
            />
          </>
        }
        autoFocus={false}
      />,
    );

    expect(screen.getByText("ready.png is ready")).toBeInTheDocument();
    expect(screen.getByText("Uploading upload.webp")).toBeInTheDocument();
    expect(screen.getByText("failed.png: Storage rejected the file")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove upload.webp" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove ready.png" }));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("AgentComposer shell", () => {
  beforeEach(() => {
    reducedMotion = false;
    phoneLayout = false;
    installBrowserStubs();
  });

  it("owns one attachment row and places scope plus action in one capsule", () => {
    const { container } = renderThemed(
      <AgentComposer
        topStrip={<span>Evidence · 1 ready</span>}
        stripTrailing={<button type="button">Context 42%</button>}
        attachments={
          <>
            <AttachmentChip name="scorecard.png" type="image/png" size={2040} status="ready" />
            <AttachmentChip
              name="rough-work.jpg"
              type="image/jpeg"
              size={1800}
              status="error"
              error="Upload failed"
              onRetry={vi.fn()}
              onRemove={vi.fn()}
            />
          </>
        }
        status={<span>1 failed file won’t be sent.</span>}
        field={<textarea aria-label="Message" />}
        leading={<button type="button">Commands</button>}
        scope={<button type="button">25–31 Dec</button>}
        trailing={<button type="button">Send</button>}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByText("Context 42%")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-agent-composer-attachments]")).toHaveLength(1);
    const rows = screen.getAllByRole("group", { name: /Attachments/ });
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByText("scorecard.png")).toBeInTheDocument();
    expect(within(rows[0]!).getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(
      within(rows[0]!).getByRole("button", { name: /Remove rough-work\.jpg/ }),
    ).toBeInTheDocument();

    const capsule = container.querySelector("[data-agent-composer-capsule]")!;
    expect(capsule).not.toBeNull();
    expect(capsule.contains(screen.getByRole("button", { name: "25–31 Dec" }))).toBe(true);
    expect(capsule.contains(screen.getByRole("button", { name: "Send" }))).toBe(true);
  });

  it("collapses Chat and Mock to a Send-only capsule without an empty scope label", () => {
    const { container } = renderThemed(
      <AgentComposer
        topStrip={<span>Evidence</span>}
        stripTrailing={<button type="button">Context 18%</button>}
        field={<textarea aria-label="Message" />}
        leading={<button type="button">Commands</button>}
        trailing={<button type="button">Send</button>}
        onSubmit={vi.fn()}
      />,
    );
    const capsule = container.querySelector("[data-agent-composer-capsule]")!;
    expect(container.querySelector("[data-agent-composer-scope]")).toBeNull();
    expect(capsule.textContent?.trim()).toBe("Send");
    expect(capsule.contains(screen.getByRole("button", { name: "Send" }))).toBe(true);
  });

  it("keeps the green beam as a stationary ring when reduced motion is on", () => {
    reducedMotion = true;
    const { container } = renderThemed(
      <AgentComposerBeam active>
        <AgentComposer
          field={<textarea aria-label="Message" />}
          trailing={<button type="button">Send</button>}
          onSubmit={vi.fn()}
        />
      </AgentComposerBeam>,
    );
    const staticRing = container.querySelector("[data-composer-beam-static]");
    expect(staticRing).not.toBeNull();
    expect(staticRing?.className).toContain("var(--ask-beam)");
  });
});

describe("MentionMenu explanations", () => {
  it("renders a best-match badge, concise reason and scope preview", () => {
    render(
      <MentionMenu
        id="menu"
        label="Composer tools"
        trigger="/"
        query=""
        activeIndex={0}
        menuRef={{ current: null }}
        onActiveIndexChange={vi.fn()}
        onSelect={vi.fn()}
        options={[
          {
            id: "add-mock",
            label: "Add Mock",
            description: "Read a scorecard",
            bestMatch: true,
            matchReason: "Uses 1 ready image",
            scopeSummary: "No extra setup",
          },
          {
            id: "plan-todo",
            label: "Plan Todo",
            description: "Plan dated tasks",
            matchReason: "Plan Todo doesn’t accept files",
            scopeSummary: "Date range",
          },
        ]}
      />,
    );
    const best = screen.getByRole("option", { name: /Add Mock/ });
    expect(best).toHaveAttribute("aria-selected", "true");
    expect(best).toHaveAttribute("data-menu-best-match", "true");
    expect(within(best).getByText("Best match")).toBeInTheDocument();
    expect(within(best).getByText("Uses 1 ready image")).toBeInTheDocument();
    expect(within(best).getByText("Scope: No extra setup")).toBeInTheDocument();

    const todo = screen.getByRole("option", { name: /Plan Todo/ });
    expect(within(todo).getByText("Plan Todo doesn’t accept files")).toBeInTheDocument();
    expect(within(todo).getByText("Scope: Date range")).toBeInTheDocument();
  });
});
