// @vitest-environment jsdom

import * as React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FilterBar, matchFilters, type Filter, type FilterField } from "./filter-bar";

beforeAll(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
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
  if (!Element.prototype.animate) {
    Element.prototype.animate = () =>
      ({ finished: Promise.resolve(), cancel() {}, onfinish: null }) as unknown as Animation;
  }
});

afterEach(() => cleanup());

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

describe("FilterBar range fields", () => {
  it("matches between filters inclusively with either bound open", () => {
    const rows = [
      { id: "a", date: "2026-01-01" },
      { id: "b", date: "2026-01-15" },
      { id: "c", date: "2026-02-01" },
      { id: "d", date: "not-a-date" },
    ];
    const fields: FilterField<(typeof rows)[number]>[] = [
      { id: "date", label: "Attempt date", type: "range" },
    ];
    const between = (from?: string, to?: string): Filter[] => [
      { id: "d", field: "date", op: "between", from, to },
    ];
    const ids = (filters: Filter[]) => matchFilters(rows, filters, fields).map((row) => row.id);

    expect(ids(between("2026-01-01", "2026-01-31"))).toEqual(["a", "b"]);
    expect(ids(between("2026-01-15", undefined))).toEqual(["b", "c"]);
    expect(ids(between(undefined, "2026-01-15"))).toEqual(["a", "b"]);
    expect(ids(between("2026-01-01", "2026-01-15"))).toEqual(["a", "b"]);
    expect(matchFilters(rows, between(), fields)).toEqual(rows);
  });

  it("renders a between chip that cannot flip op and removes back to empty", () => {
    const fields: FilterField[] = [{ id: "date", label: "Attempt date", type: "range" }];
    const onValueChange = vi.fn();
    render(
      <FilterBar
        fields={fields}
        hotkey={null}
        defaultValue={[
          { id: "d", field: "date", op: "between", from: "2026-01-01", to: "2026-01-31" },
        ]}
        onValueChange={onValueChange}
      />,
    );
    const chip = screen.getByRole("group", { name: "Attempt date between 1 Jan – 31 Jan" });
    expect(
      within(chip).getByRole("button", {
        name: "Attempt date between 1 Jan – 31 Jan. Change the value",
      }),
    ).toBeInTheDocument();
    expect(within(chip).queryByRole("button", { name: /Change it/ })).not.toBeInTheDocument();

    fireEvent.click(within(chip).getByRole("button", { name: "Remove Attempt date filter" }));
    expect(onValueChange).toHaveBeenLastCalledWith([]);
  });

  it("opens the shared date-range picker from the range step and commits a between filter", async () => {
    const fields: FilterField[] = [{ id: "date", label: "Attempt date", type: "range" }];
    const onValueChange = vi.fn();
    render(<FilterBar fields={fields} hotkey={null} onValueChange={onValueChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(screen.getByRole("option", { name: "Attempt date" }));
    expect(screen.getByRole("button", { name: "Back to properties" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Any date/ }));

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Today" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));

    const today = dayKey(new Date());
    expect(onValueChange).toHaveBeenLastCalledWith([
      { id: expect.any(String), field: "date", op: "between", from: today, to: today },
    ]);
  });
});
