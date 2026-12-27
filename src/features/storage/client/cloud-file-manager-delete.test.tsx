// @vitest-environment jsdom

import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { CloudFileManager, type CloudFileManagerProps } from "./cloud-file-manager";
import type { CloudFileView } from "../file-view";

function file(id: string, name: string): CloudFileView {
  return {
    id,
    name,
    kind: "pdf",
    contentType: "application/pdf",
    byteSize: 1_024,
    source: "chat",
    createdAt: "2026-12-27T12:00:00.000Z",
    deleteAfter: null,
    hoursLeft: null,
    folderId: null,
    url: null,
    downloadUrl: null,
  };
}

function renderManager(
  selected: string[],
  options: Partial<
    Pick<CloudFileManagerProps, "onDelete" | "onRename" | "onShare" | "onOpen" | "onSelectedChange">
  > = {},
) {
  return render(
    <CloudFileManager
      presentation="storage"
      files={[
        file("file-one", "report.pdf"),
        file("file-two", "notes.pdf"),
        file("file-three", "draft.pdf"),
      ]}
      usage={null}
      query=""
      onQueryChange={vi.fn()}
      source="all"
      onSourceChange={vi.fn()}
      view="list"
      onViewChange={vi.fn()}
      selected={selected}
      onSelectedChange={vi.fn()}
      onUpload={vi.fn()}
      {...options}
    />,
  );
}

function openMenu(name = "report.pdf") {
  fireEvent.contextMenu(screen.getByRole("row", { name: new RegExp(`${name},`) }));
  return screen.getByRole("menu", { name: `Actions for ${name}` });
}

describe("CloudFileManager delete capability", () => {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", vi.fn());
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

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("omits Delete, its tooltip/shortcut, and destructive key handling without onDelete", () => {
    const onOpen = vi.fn();
    renderManager(["file-one"], { onOpen });

    const trigger = screen.getByRole("button", { name: "More actions for report.pdf" });
    expect(trigger).not.toHaveAttribute("title", expect.stringMatching(/delete/i));
    expect(screen.queryByRole("button", { name: /delete|remove/i })).not.toBeInTheDocument();

    const menu = within(openMenu());
    expect(menu.queryByRole("menuitem", { name: /delete|remove/i })).not.toBeInTheDocument();
    expect(menu.queryAllByRole("separator")).toHaveLength(0);
    expect(menu.queryByText("Del")).not.toBeInTheDocument();
    expect(menu.getByRole("menuitem", { name: "Open" })).toBeInTheDocument();
    expect(menu.getByRole("menuitem", { name: "Deselect" })).toBeInTheDocument();

    const region = screen.getByRole("region", { name: "Files" });
    expect(fireEvent.keyDown(region, { key: "Delete" })).toBe(true);
    expect(fireEvent.keyDown(region, { key: "Backspace" })).toBe(true);
    fireEvent.keyDown(screen.getByRole("row", { name: /report.pdf,/ }), { key: "Enter" });
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "file-one" }));
  });

  it("keeps optional Rename and Share while removing the trailing deleted group", () => {
    renderManager(["file-one"], { onRename: vi.fn(), onShare: vi.fn() });
    const menu = within(openMenu());
    expect(menu.getByRole("menuitem", { name: /^Rename/ })).toBeInTheDocument();
    expect(menu.getByRole("menuitem", { name: "Share" })).toBeInTheDocument();
    expect(menu.queryByRole("menuitem", { name: /delete|remove/i })).not.toBeInTheDocument();
    expect(menu.queryAllByRole("separator")).toHaveLength(1);
  });

  it("retains the current grouped menu target and selected-ID keyboard actions when enabled", () => {
    const onDelete = vi.fn();
    renderManager(["file-one", "file-two"], { onDelete });
    fireEvent.click(within(openMenu()).getByRole("menuitem", { name: /^Delete 2 files/ }));
    expect(onDelete).toHaveBeenLastCalledWith(["file-one", "file-two"]);

    const region = screen.getByRole("region", { name: "Files" });
    fireEvent.keyDown(region, { key: "Delete" });
    expect(onDelete).toHaveBeenLastCalledWith(["file-one", "file-two"]);
    fireEvent.keyDown(region, { key: "Backspace" });
    expect(onDelete).toHaveBeenCalledTimes(3);
    expect(onDelete).toHaveBeenLastCalledWith(["file-one", "file-two"]);

    fireEvent.click(screen.getByRole("button", { name: /^Delete$/ }));
    expect(onDelete).toHaveBeenLastCalledWith(["file-one", "file-two"]);

    fireEvent.click(within(openMenu("draft.pdf")).getByRole("menuitem", { name: /^Delete/ }));
    expect(onDelete).toHaveBeenLastCalledWith(["file-three"]);
    expect(onDelete).toHaveBeenCalledTimes(5);
  });
});
