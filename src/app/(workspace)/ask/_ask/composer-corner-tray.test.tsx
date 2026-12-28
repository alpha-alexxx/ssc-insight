// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render as baseRender, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PromptComposer } from "@/features/ai/client/prompt-composer";
import {
  CHAT_ATTACHMENT_ACCEPT,
  CHAT_DOCUMENT_ACCEPT,
} from "@/features/storage/chat-attachment-policy";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import type { CloudFileView } from "@/features/storage/file-view";
import type { CloudFileManagerProps } from "@/features/storage/client/cloud-file-manager";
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

const cloud = vi.fn();
const surface = vi.fn();
function render(ui: React.ReactElement) {
  const result = baseRender(<ThemeStyleProvider>{ui}</ThemeStyleProvider>);
  return {
    ...result,
    rerender: (next: React.ReactElement) =>
      result.rerender(<ThemeStyleProvider>{next}</ThemeStyleProvider>),
  };
}
let manager: CloudFileManagerProps | undefined;
const realManager = { enabled: false };

vi.mock("@/features/storage/client/use-cloud-files", () => ({
  useCloudFiles: (options: unknown) => cloud(options),
}));
vi.mock("@/features/storage/client/cloud-upload-provider", () => ({
  useUploadSurface: (enabled: boolean) => surface(enabled),
}));
vi.mock("@/features/storage/client/cloud-file-manager", async () => {
  const actual = await vi.importActual<
    typeof import("@/features/storage/client/cloud-file-manager")
  >("@/features/storage/client/cloud-file-manager");
  return {
    CloudFileManager: (props: CloudFileManagerProps) => {
      manager = props;
      if (realManager.enabled) return <actual.CloudFileManager {...props} />;
      return (
        <div>
          {props.files.map((file) => (
            <span key={file.id}>
              <button type="button" onClick={() => props.onOpen?.(file)}>
                Open {file.name}
              </button>
              <input
                type="checkbox"
                aria-label={`Select ${file.name}`}
                checked={props.selected.includes(file.id)}
                onChange={() =>
                  props.onSelectedChange(
                    props.selected.includes(file.id)
                      ? props.selected.filter((id) => id !== file.id)
                      : [...props.selected, file.id],
                  )
                }
              />
            </span>
          ))}
          <button onClick={() => props.onSelectedChange([props.files[0]?.id ?? ""])}>
            Select recent
          </button>
        </div>
      );
    },
  };
});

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
  manager = undefined;
  realManager.enabled = false;
});

function recent(id: string, name: string, type = "image/png"): CloudFileView {
  return {
    id,
    name,
    source: "chat",
    contentType: type,
    byteSize: 16,
    kind: type === "image/png" ? "image" : "other",
    createdAt: "2026-12-27T10:00:00Z",
    deleteAfter: null,
    hoursLeft: null,
    folderId: null,
    url: `/signed/${id}`,
    downloadUrl: "",
  };
}

const defaults = {
  recent: [
    recent("1", "first.png"),
    recent("2", "notes.pdf", "application/pdf"),
    recent("3", "third.png"),
    recent("4", "fourth.png"),
  ],
  usage: null,
  isLoading: false,
  error: null,
  errorCode: null,
  uploading: 0,
  refresh: vi.fn(),
};

beforeEach(() => {
  cloud.mockReturnValue({
    ...defaults,
    fetchNextPage: () => Promise.resolve(),
    refresh: () => Promise.resolve(),
    upload: () => Promise.resolve([]),
    uploadFiles: () => Promise.resolve([]),
    cloudRemove: () => Promise.resolve(),
    remove: () => Promise.resolve(),
    refs: [],
    markUnused: () => {},
    release: () => {},
    reset: () => {},
    busy: false,
    atCapacity: false,
    scopes: {},
    limits: {},
  });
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

  it("closes its disclosure only after the supplied real tray invokes add", async () => {
    cloud.mockReturnValue(defaults);
    const onAdd = vi.fn();
    render(
      <PromptComposer
        onSubmit={vi.fn()}
        onFilesSelected={vi.fn()}
        attachmentTray={<AttachmentTray cloudAvailable onAdd={onAdd} />}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add attachments" }));
    fireEvent.click(screen.getByRole("button", { name: "Open first.png" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith([expect.objectContaining({ id: "1" })]));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Attachment sources" })).not.toBeInTheDocument(),
    );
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

describe("recent attachment tray", () => {
  it("uses the enabled owner query, limits recent files and forwards native documents to the same preparation callback", () => {
    cloud.mockReturnValue(defaults);
    const onAdd = vi.fn();
    const onFiles = vi.fn();
    render(
      <AttachmentTray
        accept={CHAT_ATTACHMENT_ACCEPT}
        cloudAvailable
        onAdd={onAdd}
        onFilesSelected={onFiles}
        onOpenCloud={vi.fn()}
      />,
    );
    expect(cloud).toHaveBeenCalledWith({ enabled: true, withTree: false });
    expect(surface).toHaveBeenCalledWith(true);
    expect(manager?.files.map((file) => file.id)).toEqual(["1", "2", "3"]);
    const camera = screen.getByLabelText("Camera native file choice");
    expect(camera).toHaveAttribute("capture", "environment");
    expect(camera).toHaveAttribute("accept", CHAT_ATTACHMENT_ACCEPT);
    const files = screen.getByLabelText("Files native file choice");
    expect(files).not.toHaveAttribute("capture");
    expect(files).toHaveAttribute("accept", CHAT_ATTACHMENT_ACCEPT);
    expect(screen.getByRole("button", { name: "Cloud Storage" })).toBeEnabled();
    const file = new File(["pdf"], "scorecard.pdf", { type: "application/pdf" });
    fireEvent.change(files, {
      target: { files: [file] },
    });
    expect(onFiles).toHaveBeenCalledWith([file]);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("routes real recent files, including multi-selection, through the shared preparation callback", async () => {
    cloud.mockReturnValue(defaults);
    const onAdd = vi.fn(() => Promise.resolve());
    const onOpenCloud = vi.fn();
    const { rerender } = render(
      <AttachmentTray cloudAvailable onAdd={onAdd} onOpenCloud={onOpenCloud} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open first.png" }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith([defaults.recent[0]]));
    const boxes = screen.getAllByRole("checkbox");
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[2]!);
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.queryByText("Added to your next message")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add 2 selected files" }));
    await waitFor(() =>
      expect(onAdd).toHaveBeenLastCalledWith([defaults.recent[0], defaults.recent[3]]),
    );
    expect(screen.queryByText("Added to your next message")).not.toBeInTheDocument();
    rerender(
      <AttachmentTray
        cloudAvailable
        onAdd={onAdd}
        onOpenCloud={onOpenCloud}
        preparedCloudIds={new Set(["1", "4"])}
      />,
    );
    expect(screen.getByText("Added to your next message")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cloud Storage" }));
    expect(onOpenCloud).toHaveBeenCalledOnce();
  });

  it("keeps real manager multi-selection controlled through preparation", async () => {
    realManager.enabled = true;
    cloud.mockReturnValue({ ...defaults, recent: defaults.recent.slice(0, 3) });
    const onAdd = vi.fn(() => Promise.resolve());
    render(<AttachmentTray cloudAvailable onAdd={onAdd} onOpenCloud={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "More actions for first.png" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Open" }));
    await waitFor(() => expect(onAdd).toHaveBeenLastCalledWith([defaults.recent[0]]));
    fireEvent.click(screen.getByRole("button", { name: "More actions for first.png" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Select" }));
    const boxes = [
      await screen.findByRole("checkbox", { name: "Select first.png" }),
      await screen.findByRole("checkbox", { name: "Select third.png" }),
    ];
    fireEvent.click(boxes[1]!);
    expect(boxes[0]).toBeChecked();
    expect(boxes[1]).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Add 2 selected files" }));
    await waitFor(() =>
      expect(onAdd).toHaveBeenLastCalledWith([defaults.recent[0], defaults.recent[2]]),
    );
  });

  it("does not claim preparation succeeded and keeps a failed recent choice retryable", async () => {
    cloud.mockReturnValue(defaults);
    const onAdd = vi
      .fn<(_: CloudFileView[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error("Synthetic preparation failure"))
      .mockResolvedValueOnce();
    render(<AttachmentTray cloudAvailable onAdd={onAdd} />);
    const recent = () => screen.getByRole("button", { name: "Open first.png" });
    fireEvent.click(recent());
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Added to your next message")).not.toBeInTheDocument();
    fireEvent.click(recent());
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2));
    expect(onAdd).toHaveBeenLastCalledWith([defaults.recent[0]]);
  });

  it("separates disabled cloud storage from local documents and document-only vision limits without fabricating photos", () => {
    cloud.mockReturnValue(defaults);
    const { rerender } = render(
      <AttachmentTray
        onAdd={vi.fn()}
        onFilesSelected={vi.fn()}
        accept={CHAT_ATTACHMENT_ACCEPT}
        cloudReason="Cloud Storage is not configured."
      />,
    );
    expect(cloud).toHaveBeenCalledWith({ enabled: false, withTree: false });
    expect(surface).toHaveBeenCalledWith(false);
    expect(screen.getByRole("status")).toHaveTextContent("Cloud Storage is not configured.");
    expect(screen.getByRole("button", { name: "Files" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Cloud Storage" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Select recent" })).not.toBeInTheDocument();
    rerender(
      <AttachmentTray
        onAdd={vi.fn()}
        onFilesSelected={vi.fn()}
        accept={CHAT_DOCUMENT_ACCEPT}
        cloudAvailable
        cloudReason="Image understanding is off."
      />,
    );
    expect(screen.queryByLabelText("Camera native file choice")).not.toBeInTheDocument();
    expect(screen.queryByText("Open first.png")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Files native file choice")).toHaveAttribute(
      "accept",
      CHAT_DOCUMENT_ACCEPT,
    );
    expect(screen.getByText(/readable documents, not image understanding/)).toBeInTheDocument();
  });
});
