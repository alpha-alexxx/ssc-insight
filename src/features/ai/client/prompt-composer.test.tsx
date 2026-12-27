// @vitest-environment jsdom

import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentComposer, AgentComposerBeam } from "@/components/ui/agent-composer";
import { TodoSchedulePicker } from "@/features/ai/client/todo-schedule-picker";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { MentionMenu } from "@/components/ui/mention-menu";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { PromptComposer, type PromptComposerCommand } from "./prompt-composer";

let reducedMotion = false;
let phoneLayout = false;
let coarsePointer = false;

function installBrowserStubs() {
  window.matchMedia = vi.fn((query: string) => ({
    matches:
      query === "(prefers-reduced-motion: reduce)"
        ? reducedMotion
        : query === "(max-width: 39.9375rem)"
          ? phoneLayout
          : query === "(pointer: coarse)" || query === "@media(pointer:coarse)"
            ? coarsePointer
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
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
      setTimeout(() => this.dispatchEvent(new Event("close")), 0);
    },
  });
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
    coarsePointer = false;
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

  it("applies empty and max-length gates without truncating the draft, with allowEmpty as an explicit override", () => {
    const onSubmit = vi.fn();
    const { rerender } = renderThemed(
      <PromptComposer onSubmit={onSubmit} maxLength={4} autoFocus={false} />,
    );
    const send = () => screen.getByRole("button", { name: "Send" });
    expect(send()).toBeDisabled();
    const field = screen.getByRole("textbox");
    expect(field).not.toHaveAttribute("maxlength");
    fireEvent.change(field, { target: { value: "1234" } });
    expect(send()).toBeEnabled();
    fireEvent.change(field, { target: { value: "12345" } });
    expect(field).toHaveValue("12345");
    expect(send()).toBeDisabled();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(
      <ThemeStyleProvider>
        <PromptComposer onSubmit={onSubmit} allowEmpty autoFocus={false} />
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

  it("preserves the arrow-selected command through keyup and Enter without submitting", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onChat = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={onSubmit}
        commands={[
          { id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() },
          { id: "add-mock", label: "Add Mock", onSelect: vi.fn() },
          { id: "chat", label: "Chat", onSelect: onChat },
        ]}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");
    await user.type(field, "/");
    const chat = screen.getByRole("option", { name: /Chat/ });
    expect(chat).toHaveAttribute("aria-selected", "false");
    await user.keyboard("{ArrowUp}");
    expect(chat).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(onChat).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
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

    const message = screen.getByRole("textbox", { name: "Message" }) as HTMLTextAreaElement;
    message.focus();
    message.setSelectionRange(message.value.length, message.value.length);
    fireEvent.select(message);

    await user.click(screen.getByRole("button", { name: "Open tools" }));
    await user.click(screen.getByRole("option", { name: /Plan Todo/ }));

    expect(onSelectTodo).toHaveBeenCalledTimes(1);
    expect(onSelectMock).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(message).toHaveValue("Keep this draft");
    expect(message).toHaveFocus();
    expect(message).toHaveProperty("selectionStart", 15);
    expect(message).toHaveProperty("selectionEnd", 15);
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
  it("keeps drafts editable while pending and retains empty, disabled, and failure-only Send gates", () => {
    const onSubmit = vi.fn();
    const { rerender } = renderThemed(
      <PromptComposer
        defaultValue="Draft with evidence"
        canSend
        attachmentReadiness={{ ready: 1, pending: 1, failed: 0 }}
        onSubmit={onSubmit}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");
    expect(field).toBeEnabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sending is paused; your draft remains editable",
    );
    fireEvent.change(field, { target: { value: "Draft edited while evidence uploads" } });
    expect(field).toHaveValue("Draft edited while evidence uploads");
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(
      <ThemeStyleProvider>
        <PromptComposer
          canSend
          disabled
          disabledReason="AI is unavailable"
          onSubmit={onSubmit}
          autoFocus={false}
        />
      </ThemeStyleProvider>,
    );
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    rerender(
      <ThemeStyleProvider>
        <PromptComposer
          canSend={false}
          attachmentReadiness={{ ready: 0, pending: 0, failed: 1 }}
          onSubmit={onSubmit}
          autoFocus={false}
        />
      </ThemeStyleProvider>,
    );
    expect(screen.getByRole("textbox")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("1 excluded from ranking and sending");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends mixed ready and failed evidence once with explicit failure disclosure", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderThemed(
      <PromptComposer
        defaultValue="Use only the ready scorecard"
        canSend
        allowEmpty
        attachmentReadiness={{ ready: 1, pending: 0, failed: 1 }}
        onSubmit={onSubmit}
        autoFocus={false}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "1 ready, 1 excluded from ranking and sending",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("Use only the ready scorecard");
  });

  it("uses the real Todo schedule picker for reviewed dates without submitting", async () => {
    reducedMotion = true;
    const onValueChange = vi.fn();
    const onSubmit = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={onSubmit}
        canSend
        scope={
          <TodoSchedulePicker value={{ date: "", endDate: "" }} onValueChange={onValueChange} />
        }
        autoFocus={false}
      />,
    );
    const opener = screen.getByRole("button", { name: "Schedule task" });
    const form = opener.closest("form");
    expect(form).not.toBeNull();
    const onFormSubmit = vi.fn();
    form?.addEventListener("submit", onFormSubmit);
    const user = userEvent.setup();
    await user.click(opener);
    const dialog = await screen.findByRole("dialog", { name: "Schedule task" });
    const apply = within(dialog).getByRole("button", { name: "Apply" });
    expect(apply).toBeDisabled();
    const [start, end] = within(dialog)
      .getAllByRole("gridcell")
      .filter((day) => day.getAttribute("aria-disabled") !== "true");
    if (!start || !end) throw new Error("the calendar has no selectable date range");
    const isoDate = (day: HTMLElement) => {
      const label = day.getAttribute("aria-label");
      const match = /^([A-Za-z]+), (\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(label ?? "");
      if (!match) throw new Error(`unrecognized calendar day label: ${label}`);
      const month = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ].indexOf(match[3]);
      if (month < 0) throw new Error(`invalid calendar day label: ${label}`);
      const parsed = new Date(Date.UTC(Number(match[4]), month, Number(match[2]), 12));
      return parsed.toISOString().slice(0, 10);
    };
    const date = isoDate(start);
    const endDate = isoDate(end);
    await user.click(start);
    await user.click(end);
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(start).toHaveAttribute("aria-selected", "true");
    expect(end).toHaveAttribute("aria-selected", "true");
    expect(end).not.toBe(start);
    expect(apply).toBeEnabled();
    await user.click(apply);
    await waitFor(() => expect(onValueChange).toHaveBeenCalledTimes(1));
    expect(onValueChange).toHaveBeenCalledWith({ date, endDate });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Schedule task" })).toBeNull());
    expect(opener).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onFormSubmit).not.toHaveBeenCalled();
  });

  it("removes only the active typed token and restores the caret and field focus", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onMock = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={onSubmit}
        commands={[
          { id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() },
          { id: "add-mock", label: "Add Mock", onSelect: onMock },
        ]}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");
    fireEvent.change(field, {
      target: { value: "Before /mock after", selectionStart: 12, selectionEnd: 12 },
    });
    await user.click(screen.getByRole("option", { name: /Add Mock/ }));
    expect(onMock).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(field).toHaveValue("Before  after");
    expect(field).toHaveFocus();
    expect(field).toHaveProperty("selectionStart", 7);
    expect(field).toHaveProperty("selectionEnd", 7);
  });

  it("replaces a mid-paragraph token after asynchronous close and controlled pointer selection", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function ControlledComposer() {
      const [value, setValue] = React.useState("Review /mock this before after");
      const [mode, setMode] = React.useState("chat");
      return (
        <PromptComposer
          value={value}
          onValueChange={setValue}
          onSubmit={onSubmit}
          commands={[
            { id: "plan-todo", label: "Plan Todo", onSelect: () => setMode("plan-todo") },
            { id: "add-mock", label: "Add Mock", onSelect: () => setMode("add-mock") },
            { id: "chat", label: "Chat", onSelect: () => setMode("chat") },
          ]}
          modePicker={{ commandId: mode, label: mode === "chat" ? "Chat" : "Add Mock" }}
          autoFocus={false}
        />
      );
    }
    renderThemed(<ControlledComposer />);
    const field = screen.getByRole("textbox") as HTMLTextAreaElement;
    field.focus();
    field.setSelectionRange(12, 12);
    fireEvent.select(field);
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("listbox", { name: "Composer tools" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Open tools" }));
    await user.click(screen.getByRole("option", { name: /Add Mock/ }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(field).toHaveValue("Review  this before after");
    expect(field).toHaveFocus();
    expect(field).toHaveProperty("selectionStart", 7);
    expect(field).toHaveProperty("selectionEnd", 7);
  });

  it("opens only the cloud picker from both @ and the attached Cloud Storage action", async () => {
    const user = userEvent.setup();
    const onOpenCloud = vi.fn();
    const onSubmit = vi.fn();
    const onFilesSelected = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={onSubmit}
        onFilesSelected={onFilesSelected}
        onOpenCloud={onOpenCloud}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");
    const form = field.closest("form");
    expect(form).not.toBeNull();
    const onFormSubmit = vi.fn();
    if (form) form.addEventListener("submit", onFormSubmit);
    const opener = screen.getByRole("button", { name: "Add files" });
    await user.click(opener);
    await user.click(screen.getByRole("menuitem", { name: /Cloud Storage/ }));
    expect(onOpenCloud).toHaveBeenCalledTimes(1);
    expect(onFilesSelected).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onFormSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(opener).toHaveFocus());

    await user.type(field, "@");
    await user.keyboard("{Enter}");
    expect(onOpenCloud).toHaveBeenCalledTimes(2);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onFormSubmit).not.toHaveBeenCalled();
  });

  it("ranks ready images without counting pending or failed evidence and rejects files for Todo", () => {
    renderThemed(
      <PromptComposer
        defaultValue="/"
        onSubmit={vi.fn()}
        commands={[
          {
            id: "plan-todo",
            label: "Plan Todo",
            compatibility: { evidence: [], rejection: "Plan Todo accepts no files" },
            onSelect: vi.fn(),
          },
          {
            id: "add-mock",
            label: "Add Mock",
            compatibility: { evidence: ["image"], boost: 2 },
            onSelect: vi.fn(),
          },
        ]}
        evidenceSummary={{
          readyEvidence: ["image"],
          readyCount: 1,
          pendingCount: 2,
          failedCount: 1,
        }}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");
    fireEvent.select(field, { target: { selectionStart: 1, selectionEnd: 1 } });
    fireEvent.change(field, { target: { value: "/", selectionStart: 1 } });
    const mock = screen.getByRole("option", { name: /Add Mock/ });
    expect(mock).toHaveAttribute("data-menu-best-match", "true");
    expect(mock).toHaveTextContent("Uses 1 ready image");
    expect(mock).not.toHaveTextContent("4 ready");
    expect(screen.getByRole("option", { name: /Plan Todo/ })).toHaveTextContent(
      "Plan Todo accepts no files",
    );
  });

  it("retains ArrowUp selection when reopening a closed typed command menu", async () => {
    const user = userEvent.setup();
    const onChat = vi.fn();
    const onSubmit = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={onSubmit}
        autoFocus={false}
        commands={[
          { id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() },
          { id: "add-mock", label: "Add Mock", onSelect: vi.fn() },
          { id: "chat", label: "Chat", onSelect: onChat },
        ]}
      />,
    );
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "/", selectionStart: 1, selectionEnd: 1 } });
    await user.click(field);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox", { name: "Composer tools" })).toBeNull();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("option", { name: /Chat/ })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(onChat).toHaveBeenCalledTimes(1);
    expect(field).toHaveValue("");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("replaces the complete token when pointer opening starts within it", async () => {
    const user = userEvent.setup();
    const onMock = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={vi.fn()}
        autoFocus={false}
        commands={[
          { id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() },
          { id: "add-mock", label: "Add Mock", onSelect: onMock },
        ]}
      />,
    );
    const field = screen.getByRole("textbox");
    fireEvent.change(field, {
      target: { value: "Review /mock this", selectionStart: 9, selectionEnd: 9 },
    });
    await user.click(screen.getByRole("button", { name: "Open tools" }));
    await user.click(screen.getByRole("option", { name: /Add Mock/ }));
    expect(onMock).toHaveBeenCalledTimes(1);
    expect(field).toHaveValue("Review  this");
    expect(field).toHaveFocus();
    expect(field).toHaveProperty("selectionStart", 7);
    expect(field).toHaveProperty("selectionEnd", 7);
  });

  it("does not remove a slash token through the mode picker", async () => {
    const user = userEvent.setup();
    const onChat = vi.fn();
    renderThemed(
      <PromptComposer
        onSubmit={vi.fn()}
        autoFocus={false}
        modePicker={{ commandId: "chat", label: "Chat" }}
        commands={[
          { id: "chat", label: "Chat", onSelect: onChat },
          { id: "add-mock", label: "Add Mock", onSelect: vi.fn() },
        ]}
      />,
    );
    const field = screen.getByRole("textbox");
    fireEvent.change(field, { target: { value: "/mock", selectionStart: 5, selectionEnd: 5 } });
    await user.click(screen.getByRole("button", { name: "Work mode: Chat" }));
    await user.click(screen.getByRole("option", { name: /Chat/ }));
    expect(onChat).toHaveBeenCalledTimes(1);
    expect(field).toHaveValue("/mock");
  });

  it("uses one mode home, Send-only Chat, and one non-submitting clear plus real Todo scope", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onClear = vi.fn();
    const commands: PromptComposerCommand[] = [
      { id: "chat", label: "Chat", onSelect: vi.fn() },
      { id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() },
      { id: "add-mock", label: "Add Mock", onSelect: vi.fn() },
    ];
    const { container, rerender } = renderThemed(
      <PromptComposer
        defaultValue="Keep this draft"
        commands={commands}
        modePicker={{ commandId: "chat", label: "Chat" }}
        topStrip={<span>Ask · Context & usage</span>}
        onSubmit={onSubmit}
        autoFocus={false}
      />,
    );
    expect(container.querySelectorAll("form[data-agent-composer]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-ask-control='command']")).toHaveLength(1);
    expect(container.querySelectorAll("[data-ask-control='mode']")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove .* tool/ })).toBeNull();
    expect(container.querySelector("[data-agent-composer-capsule]")?.textContent?.trim()).toBe("");
    expect(container.querySelector("[data-agent-composer-strip]")).not.toHaveTextContent("Chat");
    expect(
      container.querySelector("[data-agent-composer-attachments] [data-attachment-row]"),
    ).toBeNull();
    expect(
      container.querySelector("[data-agent-composer-body]")?.querySelectorAll(".overflow-y-auto"),
    ).toHaveLength(0);

    rerender(
      <ThemeStyleProvider>
        <PromptComposer
          defaultValue="Keep this draft"
          commands={commands}
          modePicker={{ commandId: "plan-todo", label: "Todo", onClear }}
          scope={<TodoSchedulePicker value={{ date: "", endDate: "" }} onValueChange={vi.fn()} />}
          topStrip={<span>Ask · Context & usage</span>}
          onSubmit={onSubmit}
          autoFocus={false}
        />
      </ThemeStyleProvider>,
    );
    const capsule = container.querySelector("[data-agent-composer-scope]");
    expect(capsule).not.toBeNull();
    expect(
      within(capsule as HTMLElement).getByRole("button", { name: "Schedule task" }),
    ).toBeEnabled();
    const clear = screen.getByRole("button", { name: "Remove Todo tool" });
    expect(screen.getAllByRole("button", { name: /Remove .* tool/ })).toHaveLength(1);
    await user.click(clear);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("Keep this draft");

    rerender(
      <ThemeStyleProvider>
        <PromptComposer
          commands={commands}
          modePicker={{ commandId: "add-mock", label: "Mock", onClear }}
          topStrip={<span>Ask · Context & usage</span>}
          onSubmit={onSubmit}
          autoFocus={false}
        />
      </ThemeStyleProvider>,
    );
    expect(screen.getAllByRole("button", { name: /Remove .* tool/ })).toHaveLength(1);
    expect(container.querySelector("[data-agent-composer-scope]")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Remove Mock tool" }));
    expect(onClear).toHaveBeenCalledTimes(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("uses the real bottom Sheet at max-width 639 and restores the field after its native close", async () => {
    phoneLayout = true;
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onPlan = vi.fn();
    renderThemed(
      <PromptComposer
        commands={[
          { id: "plan-todo", label: "Plan Todo", onSelect: onPlan },
          { id: "chat", label: "Chat", onSelect: vi.fn() },
        ]}
        modePicker={{ commandId: "chat", label: "Chat" }}
        onSubmit={onSubmit}
        autoFocus={false}
      />,
    );
    const field = screen.getByRole("textbox");
    const opener = screen.getByRole("button", { name: "Work mode: Chat" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Choose a work mode" });
    expect(dialog.tagName).toBe("DIALOG");
    expect(field).toHaveAttribute("aria-haspopup", "dialog");
    await user.click(within(dialog).getByRole("option", { name: /Plan Todo/ }));
    expect(onPlan).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(dialog).toBeVisible();
    expect(field).not.toHaveFocus();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(field).toHaveFocus();
    expect(field).toHaveProperty("selectionStart", 0);
  });

  it("resolves the mode wrapper and its actual button at the coarse target minimum", async () => {
    coarsePointer = true;
    const user = userEvent.setup();
    renderThemed(
      <PromptComposer
        commands={[
          { id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() },
          { id: "chat", label: "Chat", onSelect: vi.fn() },
        ]}
        modePicker={{ commandId: "chat", label: "Chat" }}
        onSubmit={vi.fn()}
        autoFocus={false}
      />,
    );
    const opener = screen.getByRole("button", { name: "Work mode: Chat" });
    expect(opener).toHaveClass("pointer-coarse:min-h-11");
    expect(opener.parentElement).toHaveClass("pointer-coarse:relative");
    await user.click(opener);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("listbox", { name: "Work modes" })).toBeInTheDocument();
    const field = screen.getByRole("textbox");
    field.focus();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("listbox", { name: "Work modes" })).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("closes the phone Sheet through its real cancel path and returns focus to its opener", async () => {
    phoneLayout = true;
    const user = userEvent.setup();
    renderThemed(
      <PromptComposer
        commands={[{ id: "plan-todo", label: "Plan Todo", onSelect: vi.fn() }]}
        onSubmit={vi.fn()}
        autoFocus={false}
      />,
    );
    const opener = screen.getByRole("button", { name: "Open tools" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Composer tools" });
    expect(within(dialog).getByRole("option", { name: /Plan Todo/ })).toBeInTheDocument();
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener).toHaveFocus();
    expect(opener).toHaveAttribute("aria-expanded", "false");
  });

  it("retains the draft across expansion and measures the actual Ask frame and dock", () => {
    const longDraft = Array.from({ length: 21 }, (_, index) => `word${index + 1}`).join(" ");
    const { container } = renderThemed(
      <div data-ask-frame>
        <div data-composer-dock>
          <PromptComposer
            defaultValue={longDraft}
            expandable
            placement="docked"
            onSubmit={vi.fn()}
            autoFocus={false}
          />
        </div>
      </div>,
    );
    const frame = container.querySelector<HTMLElement>("[data-ask-frame]")!;
    const dock = container.querySelector<HTMLElement>("[data-composer-dock]")!;
    const field = screen.getByRole("textbox");
    frame.getBoundingClientRect = () =>
      ({ top: 0, bottom: 700, left: 0, right: 500, width: 500, height: 700 }) as DOMRect;
    dock.getBoundingClientRect = () =>
      ({ top: 500, bottom: 620, left: 0, right: 500, width: 500, height: 120 }) as DOMRect;
    Object.defineProperty(dock, "offsetHeight", { configurable: true, value: 120 });
    Object.defineProperty(field, "offsetHeight", { configurable: true, value: 40 });
    fireEvent.change(field, { target: { value: `${longDraft} retained` } });
    fireEvent.click(screen.getByRole("button", { name: "Expand prompt editor" }));
    expect(Number.parseFloat(getComputedStyle(field).height)).toBe(120);
    expect(field).toHaveValue(`${longDraft} retained`);
    fireEvent.click(screen.getByRole("button", { name: "Collapse prompt editor" }));
    expect(field).toHaveValue(`${longDraft} retained`);
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });
});

describe("AgentComposer shell", () => {
  beforeEach(() => {
    reducedMotion = false;
    phoneLayout = false;
    coarsePointer = false;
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
