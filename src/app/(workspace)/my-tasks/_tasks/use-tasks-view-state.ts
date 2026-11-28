"use client";

import { useCallback, useState } from "react";

/** View state for the redesigned My Tasks workspace: the board/list view,
 * the calendar-selected date, and the filter set. Persisted in localStorage
 * (ssc.* pattern, like ssc.palette) so a refresh restores where the user was.
 * Search is deliberately transient — it is a query, not a place. The old
 * ssc.tasks.view key is ignored; this is a fresh v2 shape. */

export type TaskView = "board" | "list";
export type TaskSort = "priority" | "newest" | "title";

export type TaskFilters = {
  priority: "all" | "high" | "normal" | "low";
  group: string;
  /** Sort for the day list; the board keeps its fixed priority→due order. */
  sort: TaskSort;
};

export const DEFAULT_FILTERS: TaskFilters = {
  priority: "all",
  group: "all",
  sort: "priority",
};

const STORAGE_KEY = "ssc.tasks.v2";

type StoredState = {
  view: TaskView;
  /** The calendar-selected date (ISO); drives the day list and quick-add. */
  selectedDate: string;
  filters: TaskFilters;
};

const VIEWS: TaskView[] = ["board", "list"];
const PRIORITIES = ["all", "high", "normal", "low"];
const SORTS: TaskSort[] = ["priority", "newest", "title"];

function asString<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function loadStored(today: string): StoredState {
  const fallback: StoredState = {
    view: "board",
    selectedDate: today,
    filters: DEFAULT_FILTERS,
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    const rawFilters = (parsed.filters ?? {}) as Partial<TaskFilters>;
    return {
      view: asString(parsed.view, VIEWS, fallback.view),
      selectedDate: isIsoDate(parsed.selectedDate)
        ? parsed.selectedDate
        : fallback.selectedDate,
      filters: {
        priority: asString(
          rawFilters.priority,
          PRIORITIES,
          DEFAULT_FILTERS.priority,
        ) as TaskFilters["priority"],
        group:
          typeof rawFilters.group === "string"
            ? rawFilters.group
            : DEFAULT_FILTERS.group,
        sort: asString(rawFilters.sort, SORTS, DEFAULT_FILTERS.sort),
      },
    };
  } catch {
    return fallback;
  }
}

export function useTasksViewState(today: string) {
  const [state, setState] = useState<StoredState>(() =>
    typeof window === "undefined"
      ? { view: "board", selectedDate: today, filters: DEFAULT_FILTERS }
      : loadStored(today),
  );

  const persist = useCallback((next: StoredState) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable (private mode); the view still works.
    }
  }, []);

  const setView = useCallback(
    (view: TaskView) => {
      setState((current) => {
        const next = { ...current, view };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const setSelectedDate = useCallback(
    (selectedDate: string) => {
      setState((current) => {
        const next = { ...current, selectedDate };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const patchFilters = useCallback(
    (patch: Partial<TaskFilters>) => {
      setState((current) => {
        const next = { ...current, filters: { ...current.filters, ...patch } };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const clearFilters = useCallback(() => {
    setState((current) => {
      const next = { ...current, filters: DEFAULT_FILTERS };
      persist(next);
      return next;
    });
  }, [persist]);

  return {
    view: state.view,
    selectedDate: state.selectedDate,
    filters: state.filters,
    setView,
    setSelectedDate,
    patchFilters,
    clearFilters,
  };
}

/** Active-filter chips derivable from the filter state (search handled
 * separately). Empty array when everything is at its default. */
export function activeFilterEntries(filters: TaskFilters): {
  key: keyof TaskFilters;
  value: string;
  label: string;
}[] {
  const entries: {
    key: keyof TaskFilters;
    value: string;
    label: string;
  }[] = [];
  if (filters.priority !== "all") {
    entries.push({
      key: "priority",
      value: filters.priority,
      label: `${filters.priority} priority`,
    });
  }
  if (filters.group !== "all") {
    entries.push({
      key: "group",
      value: filters.group,
      label: filters.group === "ungrouped" ? "Ungrouped" : "Group",
    });
  }
  return entries;
}

export function filterCount(filters: TaskFilters): number {
  return (
    (filters.priority !== "all" ? 1 : 0) + (filters.group !== "all" ? 1 : 0)
  );
}
