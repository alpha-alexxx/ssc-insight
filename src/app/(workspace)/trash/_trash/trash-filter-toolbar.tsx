"use client";
import { Button } from "@/components/button";
import { SegmentedControl } from "@/components/segmented-control";
import { SearchInput } from "@/components/search-input";
import { LiquidTabs } from "@/components/liquid-tabs";
import {
  TRASH_KIND_META,
  TRASH_KIND_ORDER,
  type TrashKind,
  type TrashPage,
} from "@/lib/trash-core";

/**
 * The one responsive Trash toolbar: kind tabs, search, View and Sort, and the
 * Reset action. Presentational — the state, its searchParams seeding, the
 * debounce and the page reset all stay in `TrashView`, so `trashListParams`
 * keeps producing the exact same requests it always has.
 *
 * Counts are plain text inside the LiquidTabs labels, never filled chips: the
 * active drop repaints the whole label (including the chip) in the drop's
 * foreground colour, and a filled chip would be duplicated into that overlay.
 */
export function TrashFilterToolbar({
  kind,
  onKindChange,
  search,
  onSearchChange,
  status,
  onStatusChange,
  sort,
  onSortChange,
  counts,
  hasActiveFilters,
  onReset,
}: {
  kind: TrashKind | "all";
  onKindChange: (kind: TrashKind | "all") => void;
  search: string;
  onSearchChange: (search: string) => void;
  status: "all" | "expiring";
  onStatusChange: (status: "all" | "expiring") => void;
  sort: "recent" | "expiring";
  onSortChange: (sort: "recent" | "expiring") => void;
  /** Per-kind counts from the list payload; reflect search/status but not
   * kind. Absent (first load) renders the tabs without counts. */
  counts?: TrashPage["counts"];
  hasActiveFilters: boolean;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LiquidTabs
        label="Filter by type"
        size="sm"
        value={kind}
        onValueChange={(next) => onKindChange(next as TrashKind | "all")}
        tabs={(["all", ...TRASH_KIND_ORDER] as (TrashKind | "all")[]).map(
          (option) => ({
            value: option,
            label: (
              <>
                {option === "all" ? "All" : TRASH_KIND_META[option].plural}
                {counts ? (
                  <span className="ml-1.5 tabular-nums opacity-70">
                    {counts[option]}
                  </span>
                ) : null}
              </>
            ),
            ariaLabel:
              option === "all"
                ? `All${counts ? `, ${counts.all}` : ""}`
                : `${TRASH_KIND_META[option].plural}${counts ? `, ${counts[option]}` : ""}`,
          }),
        )}
      />

      <SearchInput
        className="w-full sm:w-56 md:w-64"
        size="sm"
        shortcut={null}
        placeholder="Search deleted records…"
        value={search}
        onValueChange={onSearchChange}
      />

      <div className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          View
        </span>
        <SegmentedControl
          label="Show"
          size="sm"
          value={status}
          onValueChange={(next) => onStatusChange(next as "all" | "expiring")}
          options={[
            { value: "all", label: "All" },
            { value: "expiring", label: "Expiring" },
          ]}
        />
      </div>

      <div className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Sort
        </span>
        <SegmentedControl
          label="Sort"
          size="sm"
          value={sort}
          onValueChange={(next) => onSortChange(next as "recent" | "expiring")}
          options={[
            { value: "recent", label: "Recent" },
            { value: "expiring", label: "Earliest" },
          ]}
        />
      </div>

      {hasActiveFilters ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
        >
          Reset filters
        </Button>
      ) : null}
    </div>
  );
}
