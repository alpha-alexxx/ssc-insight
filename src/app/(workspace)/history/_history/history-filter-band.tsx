"use client";

import * as React from "react";
import { PlainIcon } from "@/components/ui/icon";
import { FilterBar, type Filter } from "@/components/ui/filter-bar";
import { SearchInput } from "@/components/ui/search-input";
import type { Filters } from "@/features/attempts/domain";
import {
  applyFiltersPatch,
  filtersFrom,
  filtersPatch,
  historyFilterFields,
  isHistoryNarrowed,
  type HistoryFilterContext,
} from "@/features/attempts/client/filter-bar-adapter";

/**
 * `/history`'s filter band: Hairline's FilterBar over the URL-backed filter
 * contract, with the search field beside it and one Clear all.
 *
 * The bar is controlled by the route's `useFiltersState()`: a chip change
 * writes `Filters`, which mirrors to the address bar and feeds the same
 * `attemptListQueryOptions` key the server prefetched. Nothing is local state,
 * so a shared link or a reload restores exactly what was filtered.
 *
 * Search stays outside the bar (same precedent as `/storage`): it is a
 * contains-query over name, platform and notes, not a property/value chip.
 * Clearing everything is ONE click, so Clear all appears only when a chip, a
 * date range or the search is active and resets both.
 */
export function HistoryFilterBand({
  filters,
  onFiltersChange,
  search,
  onSearch,
  onClearAll,
  context,
  count,
  total,
  className,
}: {
  filters: Filters;
  /** Replace the bar-owned filters; `search` and other keys are preserved. */
  onFiltersChange: (next: Filters) => void;
  search: string;
  onSearch: (value: string) => void;
  /** Clears the bar chips, the date range and the search together. */
  onClearAll: () => void;
  context: HistoryFilterContext;
  /** Rows matching the current filters (the filtered total). */
  count?: number;
  /** Every saved result in the account, so "of N" has a denominator. */
  total?: number;
  className?: string;
}) {
  // FilterBar re-commits on a new `fields`/`value` identity; both are memoised
  // so a re-render from an unrelated query update cannot replay its animation.
  const fields = React.useMemo(
    () => historyFilterFields(context, filters),
    // Platform/tier lists only grow when the reader picks a value the account
    // list does not know yet (a deep link), so those are the only inputs that
    // change what the fields offer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [context, filters.platform, filters.platformNot, filters.tier, filters.tierIn, filters.tierNot],
  );
  const chips = React.useMemo(() => filtersFrom(filters), [filters]);
  const handleFilters = React.useCallback(
    (next: Filter[]) => {
      onFiltersChange(applyFiltersPatch(filters, filtersPatch(next)));
    },
    [filters, onFiltersChange],
  );

  const narrowed = isHistoryNarrowed(filters);

  return (
    <div className={className}>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
        <FilterBar
          label="Filter mock history"
          fields={fields}
          value={chips}
          onValueChange={handleFilters}
          className="min-w-0 sm:flex-1"
          // The workspace already owns "F" for search and other shortcuts; a
          // global hotkey here would hijack typing elsewhere on the page.
          hotkey={null}
          // HistoryFilterBand provides the unified Clear all (chips + search).
          hideClear
          noun={["result", "results"]}
          count={count}
          total={total}
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          <SearchInput
            size="sm"
            value={search}
            onValueChange={onSearch}
            placeholder="Search mocks"
            shortcut="/"
            aria-label="Search mocks"
            className="w-full sm:w-56"
          />
          {narrowed ? (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:px-3"
            >
              <PlainIcon name="close" size={10} className="size-2.5" />
              Clear all
            </button>
          ) : null}
        </div>
      </div>
      {search.length === 1 ? (
        <p className="mt-attached text-xs text-muted-foreground">
          Keep typing — search starts at two characters.
        </p>
      ) : null}
    </div>
  );
}
