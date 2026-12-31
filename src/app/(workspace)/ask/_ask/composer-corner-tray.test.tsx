// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render as baseRender, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PromptComposer } from "@/features/ai/client/prompt-composer";
import {
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_DOCUMENT_ACCEPT,
} from "@/features/storage/chat-attachment-policy";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { AttachmentTray } from "./attachment-tray";
import { ToolCornerTab } from "./tool-corner-tab";

function TestTray({ onSelect }: { onSelect: () => void }) {
  return (
    <div role="region" aria-label="Prepared file choices">
      <DropdownMenu
        trigger={<button>Recent file options</button>}
        items={[{ id: "select", label: "Select file", onSelect }]}
      />
    </div>
  );
}

function render(ui: React.ReactElement) {
  const result = baseRender(<ThemeStyleProvider>{ui}</ThemeStyleProvider>);
  return {
    ...result,
    rerender: (next: React.ReactElement) =>
      result.rerender(<ThemeStyleProvider>{next}</ThemeStyleProvider>),
  };
}

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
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
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(window.performance.now()), 0),
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("selected tool corner", () => {
  it("uses a dialog relationship for Todo and keeps Remove independent", () => {
    const open = vi.fn();
    const remove = vi.fn();
    render(
      <ToolCornerTab
        id="plan-todo"
        label="Plan Todo"
        popup="dialog"
        expanded
        onOpen={open}
        onRemove={remove}
      />,
    );
    const group = document.querySelector('[data-composer-command-chip="plan-todo"]');
    expect(group).toHaveAttribute("data-slot", "badge");
    expect(group).toHaveAttribute("data-tone", "primary");
    const primary = screen.getByRole("button", { name: "Open Plan Todo tool options" });
    expect(primary).toHaveAttribute("aria-haspopup", "dialog");
    expect(primary).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(primary);
    expect(open).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove Plan Todo tool" }));
    expect(remove).toHaveBeenCalledOnce();
    expect(primary.querySelector("button")).toBeNull();
  });

  it("hides Remove while a run is active so only Stop can end it", () => {
    const open = vi.fn();
    const remove = vi.fn();
    render(
      <ToolCornerTab
        id="analyse-mocks"
        label="Analyse Mocks"
        popup="dialog"
        disabled
        onOpen={open}
        onRemove={remove}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Remove Analyse Mocks tool" }),
    ).not.toBeInTheDocument();
    const primary = screen.getByRole("button", { name: "Open Analyse Mocks tool options" });
    fireEvent.click(primary);
    expect(open).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
  });

  it("has no Chat tab and reopens the actual palette for Mock", async () => {
    const chat = render(<PromptComposer onSubmit={vi.fn()} />);
    expect(document.querySelector("[data-composer-command-chip]")).toBeNull();
    chat.unmount();
    const remove = vi.fn();
    render(
      <PromptComposer
        onSubmit={vi.fn()}
        contextChip={{ id: "add-mock", label: "Add Mock", onRemove: remove }}
        commands={[{ id: "chat", label: "Chat", onSelect: vi.fn() }]}
        renderToolCorner={(tool) => <ToolCornerTab {...tool} onOpen={tool.onOpen ?? vi.fn()} />}
      />,
    );
    const primary = screen.getByRole("button", { name: "Open Add Mock tool options" });
    expect(primary).toHaveAttribute("aria-haspopup", "menu");
    fireEvent.click(primary);
    await waitFor(() => expect(primary).toHaveAttribute("aria-expanded", "true"));
    expect(screen.getByRole("combobox", { name: "Search tools" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Chat" })).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Composer tools" })).toHaveAttribute(
      "aria-modal",
      "false",
    );
    expect(screen.queryByRole("dialog", { name: /mock/i })).not.toBeInTheDocument();
  });
});

describe("attachment sources", () => {
  it("keeps ordinary file mentions coherent with their active listbox option", () => {
    render(<PromptComposer onSubmit={vi.fn()} onOpenCloud={vi.fn()} />);
    const prompt = screen.getByRole("textbox");
    fireEvent.change(prompt, { target: { value: "@" } });
    const listbox = screen.getByRole("listbox", { name: "Cloud files" });
    const option = screen.getByRole("option", { name: /Cloud Files/ });
    expect(listbox).toContainElement(option);
    expect(prompt).toHaveAttribute("aria-controls", listbox.id);
    expect(prompt).toHaveAttribute("aria-activedescendant", option.id);
    expect(prompt).toHaveAttribute("aria-haspopup", "listbox");
    expect(option).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });
  it("keeps a paperclip-owned nested menu selection inside its attachment tray", () => {
    const select = vi.fn();
    render(
      <PromptComposer
        onSubmit={vi.fn()}
        onFilesSelected={vi.fn()}
        accept={CHAT_ATTACHMENT_ACCEPT}
        attachmentTray={
          <>
            <DropdownMenu
              trigger={<button>Recent file options</button>}
              items={[{ id: "select", label: "Select file", onSelect: select }]}
            />
            <span>Prepared file choices</span>
          </>
        }
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add attachments" }));
    fireEvent.click(screen.getByRole("button", { name: "Recent file options" }));
    const item = screen.getByRole("menuitem", { name: "Select file" });
    fireEvent.pointerDown(item);
    expect(screen.getByRole("dialog", { name: "Attachment sources" })).toBeInTheDocument();
    fireEvent.click(item);
    expect(select).toHaveBeenCalledOnce();
    expect(screen.getByText("Prepared file choices")).toBeInTheDocument();
  });

  it("toggles through the paperclip directly and preserves the raw draft on Escape", async () => {
    const onFiles = vi.fn();
    render(
      <PromptComposer
        defaultValue="Keep my raw draft"
        onSubmit={vi.fn()}
        onFilesSelected={onFiles}
        attachmentTray={<TestTray onSelect={vi.fn()} />}
      />,
    );
    const paperclip = screen.getByRole("button", { name: "Add attachments" });
    expect(paperclip).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog", { name: "Attachment sources" })).not.toBeInTheDocument();
    fireEvent.click(paperclip);
    expect(paperclip).toHaveAttribute("aria-expanded", "true");
    await screen.findByRole("dialog", { name: "Attachment sources" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(paperclip).toHaveAttribute("aria-expanded", "false");
    expect(paperclip).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("Keep my raw draft");
  });

  it("shares supported tools, keyword filtering and keyboard selection between both entries", () => {
    const select = vi.fn();
    const mockSelect = vi.fn();
    const commands = [
      { id: "chat", label: "Chat", onSelect: vi.fn() },
      { id: "plan-todo", label: "Plan Todo", keywords: ["date"], onSelect: select },
      { id: "add-mock", label: "Add Mock", keywords: ["scorecard"], onSelect: mockSelect },
      { id: "disabled", label: "Unavailable tool", disabled: true, onSelect: vi.fn() },
    ];
    const { rerender } = render(
      <PromptComposer defaultValue="Keep this draft" onSubmit={vi.fn()} commands={commands} />,
    );
    const prompt = screen.getByRole("textbox");
    fireEvent.click(screen.getByRole("button", { name: "Open tools" }));
    const search = screen.getByRole("combobox", { name: "Search tools" });
    expect(search).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(3);
    fireEvent.change(search, { target: { value: "date" } });
    expect(screen.getByRole("option", { name: "Plan Todo" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.queryByRole("option", { name: "Chat" })).not.toBeInTheDocument();
    fireEvent.change(search, { target: { value: "nothing" } });
    expect(screen.getByRole("status")).toHaveTextContent("No matching commands.");
    expect(search).not.toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(select).not.toHaveBeenCalled();
    expect(prompt).toHaveValue("Keep this draft");
    fireEvent.change(search, { target: { value: "score" } });
    expect(search).toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(screen.getByRole("option", { name: "Add Mock" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.keyDown(search, { key: "Enter" });
    expect(mockSelect).toHaveBeenCalledOnce();
    expect(mockSelect).toHaveBeenCalledOnce();
    expect(prompt).toHaveValue("Keep this draft");
    rerender(
      <PromptComposer
        defaultValue="Keep this draft"
        onSubmit={vi.fn()}
        contextChip={{ id: "add-mock", label: "Add Mock", onRemove: vi.fn() }}
        commands={commands}
        renderToolCorner={(tool) => <ToolCornerTab {...tool} onOpen={tool.onOpen ?? vi.fn()} />}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open Add Mock tool options" }));
    expect(screen.getByRole("combobox", { name: "Search tools" })).toHaveFocus();
    expect(screen.getByRole("combobox", { name: "Search tools" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search tools" }), { key: "Escape" });
    expect(select).not.toHaveBeenCalled();
    expect(prompt).toHaveValue("Keep this draft");
  });

  it.each(["slash token", "command button"])(
    "closes the %s palette on Tab and restores its relevant origin focus",
    async (entry) => {
      const commands = [
        { id: "chat", label: "Chat", onSelect: vi.fn() },
        { id: "add-mock", label: "Add Mock", keywords: ["scorecard"], onSelect: vi.fn() },
      ];
      render(
        <>
          <PromptComposer defaultValue="Keep this draft" onSubmit={vi.fn()} commands={commands} />
          <button>Next field</button>
        </>,
      );
      const prompt = screen.getByRole("textbox");
      if (entry === "slash token") {
        fireEvent.change(prompt, { target: { value: "Keep /mock" } });
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Open tools" }));
      }
      const search = screen.getByRole("combobox", { name: "Search tools" });
      expect(search).toHaveFocus();
      fireEvent.change(search, { target: { value: "score" } });
      const option = screen.getByRole("option", { name: /^Add Mock/ });
      expect(screen.getAllByRole("option")).toHaveLength(1);
      expect(option).toHaveAttribute("aria-selected", "true");
      option.focus();
      expect(option).toHaveFocus();
      expect(screen.getByRole("dialog", { name: "Composer tools" })).toBeInTheDocument();
      search.focus();
      expect(search).toHaveFocus();
      // jsdom does not perform native Tab traversal. Here, verify the menu's
      // asynchronous return-focus contract; native Tab recipients are checked
      // in Chromium. Do not manufacture a next-field focus jump for it.
      expect(fireEvent.keyDown(search, { key: "Tab", cancelable: true })).toBe(true);
      const origin =
        entry === "slash token" ? prompt : screen.getByRole("button", { name: "Open tools" });
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Composer tools" })).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(origin).toHaveFocus());
      expect(prompt).toHaveValue(entry === "slash token" ? "Keep /score" : "Keep this draft");
    },
  );

  it.each(["slash token", "command button"])(
    "closes the %s palette on independent focusout without overriding the chosen control",
    async (entry) => {
      const commands = [
        { id: "chat", label: "Chat", onSelect: vi.fn() },
        { id: "add-mock", label: "Add Mock", keywords: ["scorecard"], onSelect: vi.fn() },
      ];
      render(
        <>
          <PromptComposer defaultValue="Keep this draft" onSubmit={vi.fn()} commands={commands} />
          <button>External control</button>
        </>,
      );
      const prompt = screen.getByRole("textbox");
      if (entry === "slash token") {
        fireEvent.change(prompt, { target: { value: "Keep /mock" } });
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Open tools" }));
      }
      const search = screen.getByRole("combobox", { name: "Search tools" });
      expect(search).toHaveFocus();
      fireEvent.change(search, { target: { value: "score" } });
      const option = screen.getByRole("option", { name: /^Add Mock/ });
      option.focus();
      expect(screen.getByRole("dialog", { name: "Composer tools" })).toBeInTheDocument();
      const external = screen.getByRole("button", { name: "External control" });
      // This is a genuine focusout, not the outside-pointer dismissal path.
      external.focus();
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Composer tools" })).not.toBeInTheDocument(),
      );
      expect(external).toHaveFocus();
      expect(prompt).toHaveValue(entry === "slash token" ? "Keep /score" : "Keep this draft");
    },
  );

  it("keeps the draft and restores origin focus on Escape or outside focus", async () => {
    render(
      <PromptComposer
        defaultValue="Existing draft"
        onSubmit={vi.fn()}
        commands={[{ id: "chat", label: "Chat", onSelect: vi.fn() }]}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Open tools" });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search tools" }), { key: "Escape" });
    expect(trigger).toHaveFocus();
    expect(screen.getByRole("textbox")).toHaveValue("Existing draft");
    expect(screen.queryByRole("combobox", { name: "Search tools" })).not.toBeInTheDocument();
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    await waitFor(() =>
      expect(screen.queryByRole("combobox", { name: "Search tools" })).not.toBeInTheDocument(),
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Keep /zzz" } });
    const search = screen.getByRole("combobox", { name: "Search tools" });
    expect(search).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("No matching commands.");
    fireEvent.keyDown(search, { key: "Enter" });
    fireEvent.keyDown(search, { key: "Escape" });
    expect(screen.getByRole("textbox")).toHaveValue("Keep /zzz");
    await waitFor(() => expect(screen.getByRole("textbox")).toHaveFocus());

    const prompt = screen.getByRole<HTMLTextAreaElement>("textbox");
    const raw = "Keep /before then after";
    prompt.focus();
    fireEvent.change(prompt, { target: { value: raw } });
    prompt.setSelectionRange(12, 12);
    fireEvent.select(prompt);
    const midDraftSearch = screen.getByRole("combobox", { name: "Search tools" });
    expect(midDraftSearch).toHaveValue("before");
    await waitFor(() => expect(midDraftSearch).toHaveFocus());
    fireEvent.change(midDraftSearch, { target: { value: "mock" } });
    expect(prompt).toHaveValue("Keep /mock then after");
    fireEvent.keyDown(midDraftSearch, { key: "Escape" });
    expect(prompt).toHaveValue(raw);
    await waitFor(() => expect(prompt).toHaveFocus());
    await waitFor(() => {
      expect(prompt.selectionStart).toBe(12);
      expect(prompt.selectionEnd).toBe(12);
    });

    fireEvent.change(prompt, { target: { value: "Keep /mock then after" } });
    prompt.setSelectionRange(10, 10);
    fireEvent.select(prompt);
    const outsideSearch = screen.getByRole("combobox", { name: "Search tools" });
    fireEvent.change(outsideSearch, { target: { value: "later" } });
    expect(prompt).toHaveValue("Keep /later then after");
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(outsideSearch).not.toBeInTheDocument());
    expect(prompt).toHaveValue("Keep /later then after");
    await waitFor(() => {
      expect(prompt).toHaveFocus();
      expect(prompt.selectionStart).toBe(11);
      expect(prompt.selectionEnd).toBe(11);
    });
  });
});

describe("two-chip attachment tray", () => {
  it("offers Upload files then Cloud files in one row without fetching cloud files", () => {
    const onFiles = vi.fn();
    const onOpenCloud = vi.fn();
    render(
      <AttachmentTray
        accept={CHAT_ATTACHMENT_ACCEPT}
        cloudAvailable
        onFilesSelected={onFiles}
        onOpenCloud={onOpenCloud}
      />,
    );
    const upload = screen.getByRole("button", { name: "Upload files" });
    const cloud = screen.getByRole("button", { name: "Cloud files" });
    expect(upload.parentElement).toBe(cloud.parentElement);
    expect(upload.parentElement?.className).toContain("flex items-center gap-2");
    expect(upload.className).toContain("whitespace-nowrap");
    expect(cloud.className).toContain("whitespace-nowrap");
    expect(screen.queryByRole("button", { name: /camera/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

    const files = screen.getByLabelText("Upload files native file choice");
    expect(files).not.toHaveAttribute("capture");
    expect(files).toHaveAttribute("accept", CHAT_ATTACHMENT_ACCEPT);
    const file = new File(["pdf"], "scorecard.pdf", { type: "application/pdf" });
    fireEvent.change(files, { target: { files: [file] } });
    expect(onFiles).toHaveBeenCalledWith([file]);

    fireEvent.click(cloud);
    expect(onOpenCloud).toHaveBeenCalledOnce();
  });

  it("keeps Upload files local when Cloud Storage is unavailable and explains why", () => {
    render(
      <AttachmentTray
        onFilesSelected={vi.fn()}
        accept={CHAT_ATTACHMENT_ACCEPT}
        cloudReason="Cloud Storage is not configured."
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Cloud Storage is not configured.");
    expect(screen.getByRole("button", { name: "Upload files" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Cloud files" })).toBeDisabled();
  });

  it("keeps documents readable without fabricating photo support", () => {
    const { rerender } = render(
      <AttachmentTray onFilesSelected={vi.fn()} accept={CHAT_DOCUMENT_ACCEPT} cloudAvailable />,
    );
    expect(screen.getByLabelText("Upload files native file choice")).toHaveAttribute(
      "accept",
      CHAT_DOCUMENT_ACCEPT,
    );
    expect(screen.getByText(/readable documents, not image understanding/)).toBeInTheDocument();
    rerender(
      <ThemeStyleProvider>
        <AttachmentTray
          onFilesSelected={vi.fn()}
          accept={CHAT_DOCUMENT_ACCEPT}
          cloudAvailable
          imageInputDisabledReason="Image understanding is off."
        />
      </ThemeStyleProvider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Image understanding is off.");
  });

  it("folds the tray open and shut while keeping it inert when closed", async () => {
    render(
      <PromptComposer
        defaultValue="Keep my raw draft"
        onSubmit={vi.fn()}
        onFilesSelected={vi.fn()}
        attachmentTray={<AttachmentTray cloudAvailable onFilesSelected={vi.fn()} />}
      />,
    );
    const paperclip = screen.getByRole("button", { name: "Add attachments" });
    expect(screen.queryByRole("dialog", { name: "Attachment sources" })).not.toBeInTheDocument();
    fireEvent.click(paperclip);
    const panel = await screen.findByRole("dialog", { name: "Attachment sources" });
    const fold = panel.parentElement?.parentElement;
    expect(fold).not.toHaveAttribute("aria-hidden");
    expect(fold?.style.gridTemplateRows).toMatch(/minmax\(0(px)?, 1fr\)/);
    expect(fold?.style.transition).toContain("grid-template-rows 200ms var(--ease-out-soft)");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(paperclip).toHaveAttribute("aria-expanded", "false");
    expect(paperclip).toHaveFocus();
    expect(fold).toHaveAttribute("aria-hidden", "true");
    expect(fold?.style.gridTemplateRows).toMatch(/minmax\(0(px)?, 0fr\)/);
    expect(fold?.style.transition).toContain("grid-template-rows 160ms");
    expect(screen.getByRole("textbox")).toHaveValue("Keep my raw draft");
  });
});
