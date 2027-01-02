// @vitest-environment jsdom

import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CommandPalette, rankCommands, type CommandItem } from "./command-palette";

const ran = vi.fn();
const items: CommandItem[] = [
  { id: "a", label: "Dashboard", onSelect: ran },
  { id: "b", label: "Settings", keywords: ["password"], onSelect: ran },
];

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>opener</button>
      <CommandPalette
        items={items}
        open={open}
        onOpenChange={setOpen}
        hotkey=""
        trigger={<button>pill</button>}
      />
    </>
  );
}

afterEach(cleanup);
beforeEach(() => {
  ran.mockReset();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })),
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

async function openPalette() {
  const opener = screen.getByText("opener");
  opener.focus();
  fireEvent.click(opener);
  const field = await screen.findByRole("combobox", { name: "Search workspace" });
  await waitFor(() => expect(field).toHaveFocus());
  return { opener, field };
}

it("hands focus back when a controlled palette is dismissed", async () => {
  render(<Host />);
  const { opener, field } = await openPalette();
  fireEvent.keyDown(field, { key: "Escape" });
  await waitFor(() => expect(opener).toHaveFocus());

  await openPalette();
  fireEvent.click(screen.getByRole("button", { name: "Close search" }));
  await waitFor(() => expect(opener).toHaveFocus());
});

it("leaves focus to the destination after a command runs", async () => {
  render(<Host />);
  const { opener, field } = await openPalette();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(ran).toHaveBeenCalledTimes(1);
  await act(async () => {});
  expect(opener).not.toHaveFocus();
});

it("moves Tab round the panel and announces the settled count", async () => {
  render(<Host />);
  const { field } = await openPalette();
  fireEvent.keyDown(field, { key: "Tab" });
  expect(screen.getByRole("button", { name: "Close search" })).toHaveFocus();
  fireEvent.change(field, { target: { value: "password" } });
  expect(await screen.findByText("1 result")).toHaveAttribute("role", "status");
});

it("never filters out a row the server already matched, and keeps Load more last", () => {
  const rows = rankCommands(
    [
      { id: "more", label: "Load more results", matched: true, keepOpen: true },
      { id: "note", label: "Tuesday mock", matched: true },
      { id: "x", label: "Trash" },
    ],
    "geometry",
  );
  expect(rows.map((row) => row.item.id)).toEqual(["note", "more"]);
});
