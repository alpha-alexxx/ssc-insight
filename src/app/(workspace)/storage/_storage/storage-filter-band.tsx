"use client";

import * as React from "react";
import {
  FilterBar,
  type Filter,
  type FilterField,
} from "@/components/filter-bar";
import { Select } from "@/components/select";
import {
  BUCKET_META,
  CLOUD_BUCKETS,
  bucketForKind,
  isBucket,
} from "@/lib/storage/kind-buckets";
import { CLOUD_KIND_LABELS } from "@/lib/storage/file-view";
import {
  SORT_LABELS,
  STORAGE_SORTS,
  type StorageSort,
  type StorageSource,
  type StorageViewQuery,
} from "@/lib/storage/list-query";

/**
 * The listing's filter band: Hairline's FilterBar over the page's query state,
 * plus the order control.
 *
 * Why a bar rather than three selects: a type filter is now a SET with both
 * directions ("Documents, PDF" / "not Archives"), and a source filter the same.
 * A bar says the whole sentence in one line, and every chip is editable in
 * place; the select it replaced could only say one thing at a time.
 *
 * Ordering is NOT a filter — it says nothing about which rows qualify — so it
 * keeps its own compact control beside the bar rather than becoming a chip that
 * would have to lie about its operator.
 *
 * The bar is controlled by the URL-backed query in the parent: a chip change is
 * a navigation, not local state, so a refresh or a shared link restores exactly
 * what was filtered and ordered.
 */

const SOURCE_LABELS: Record<StorageSource, string> = {
  library: "Library",
  chat: "Chat",
  schedule: "Schedule",
};

/** The kinds a person can name individually, in catalog order. */
const KIND_TOKENS = [
  "pdf",
  "doc",
  "sheet",
  "text",
  "image",
  "video",
  "audio",
  "archive",
  "other",
] as const;

const FIELDS: FilterField[] = [
  {
    id: "type",
    label: "Type",
    type: "option",
    options: [
      ...CLOUD_BUCKETS.map((bucket) => ({
        value: bucket,
        label: BUCKET_META[bucket].label,
      })),
      ...KIND_TOKENS.map((kind) => ({
        value: kind,
        label: CLOUD_KIND_LABELS[kind],
      })),
    ],
  },
  {
    id: "source",
    label: "Source",
    type: "option",
    options: (Object.keys(SOURCE_LABELS) as StorageSource[]).map((source) => ({
      value: source,
      label: SOURCE_LABELS[source],
    })),
  },
];

/** Stable chip ids: one per field and direction, so the bar can animate them. */
const CHIP_ID = {
  type: "t",
  typeNot: "tn",
  source: "s",
  sourceNot: "sn",
} as const;

function filtersFrom(view: StorageViewQuery): Filter[] {
  const out: Filter[] = [];
  if (view.kind.length)
    out.push({
      id: CHIP_ID.type,
      field: "type",
      op: "is",
      values: [...view.kind],
    });
  if (view.kindNot.length)
    out.push({
      id: CHIP_ID.typeNot,
      field: "type",
      op: "is not",
      values: [...view.kindNot],
    });
  if (view.source.length)
    out.push({
      id: CHIP_ID.source,
      field: "source",
      op: "is",
      values: [...view.source],
    });
  if (view.sourceNot.length)
    out.push({
      id: CHIP_ID.sourceNot,
      field: "source",
      op: "is not",
      values: [...view.sourceNot],
    });
  return out;
}

function queryFrom(
  filters: Filter[],
  current: StorageViewQuery,
): StorageViewQuery {
  const next: StorageViewQuery = {
    ...current,
    kind: [],
    kindNot: [],
    source: [],
    sourceNot: [],
  };
  for (const filter of filters) {
    if (!("values" in filter)) continue;
    const values = filter.values;
    if (filter.field === "type") {
      if (filter.op === "is") next.kind = values;
      else next.kindNot = values;
    } else if (filter.field === "source") {
      const sources = values.filter(
        (value): value is StorageSource => value in SOURCE_LABELS,
      );
      if (filter.op === "is") next.source = sources;
      else next.sourceNot = sources;
    }
  }
  return next;
}

const SORT_OPTIONS = STORAGE_SORTS.map((sort) => ({
  value: sort,
  label: SORT_LABELS[sort],
}));

export function StorageFilterBand({
  view,
  onChange,
  onClearSearch,
  className,
}: {
  view: StorageViewQuery;
  /** Replace the filters and order. A search change is its own call below. */
  onChange: (next: StorageViewQuery) => void;
  /** Clearing the search is explicit, so the bar and the search field agree. */
  onClearSearch: () => void;
  className?: string;
}) {
  // FilterBar re-commits on a new `fields`/`value` identity; both are memoised
  // so a re-render from an unrelated query update cannot replay its animation.
  const filters = React.useMemo(() => filtersFrom(view), [view]);
  const handleFilters = React.useCallback(
    (next: Filter[]) => onChange(queryFrom(next, view)),
    [onChange, view],
  );
  // The order control is the same pill the rest of the app uses. Placed before
  // the bar on narrow screens so its sentence ("Newest first") reads above the
  // chips instead of leaving "Filter" alone on its own row; they sit on one
  // line from `sm` up.
  const order = (
    <Select
      label="Sort files by"
      hideLabel
      block={false}
      size="sm"
      options={SORT_OPTIONS}
      value={view.sort}
      onValueChange={(sort) => onChange({ ...view, sort: sort as StorageSort })}
    />
  );

  /**
   * "Clear all" is the bar's own Clear plus the search: the bar can only clear
   * its chips, and the page's rules are that a reader leaves a filtered view in
   * ONE click. It appears only when something is actually filtered.
   */
  const hasChips =
    view.kind.length > 0 ||
    view.kindNot.length > 0 ||
    view.source.length > 0 ||
    view.sourceNot.length > 0;
  const clearAll = () => {
    onClearSearch();
    onChange({ ...view, kind: [], kindNot: [], source: [], sourceNot: [] });
  };

  return (
    <div className={className}>
      {/*
        One 8px gutter on both axes, at every breakpoint. The bar's own box
        stays `min-w-0` so it takes the free space and wraps its chips inside
        itself rather than forcing the pill and "Clear all" onto separate
        lines; every item on the row shares the same 28px chip height.
      */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
        <span className="order-first shrink-0 sm:order-none">{order}</span>
        <FilterBar
          label="Filter files"
          fields={FIELDS}
          value={filters}
          onValueChange={handleFilters}
          className="min-w-0 sm:flex-1"
          // The workspace already owns "F" for search and other shortcuts;
          // a global hotkey here would hijack typing elsewhere on the page.
          hotkey={null}
          noun={["file", "files"]}
        />
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          {view.q ? (
            <span className="flex h-7 max-w-full items-center gap-1.5 rounded-full bg-muted px-3 text-[12px] text-foreground">
              <span className="min-w-0 truncate">“{view.q}”</span>
              <button
                type="button"
                aria-label="Clear the search"
                onClick={onClearSearch}
                className="grid size-4 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <svg
                  viewBox="0 0 12 12"
                  className="size-2.5"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 3l6 6M9 3l-6 6"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </span>
          ) : null}
          {hasChips ? (
            <button
              type="button"
              onClick={clearAll}
              className="h-7 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              Clear all
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * The tile hand-off.
 *
 * A category tile in the overview filters by one token; the chip band reads the
 * same token, so a tile and a chip always describe the same set. Kept here so a
 * future tile change cannot invent a second vocabulary.
 */
export function tileTokenFor(kind: string): string {
  return isBucket(kind) ? kind : (bucketForKind(kind) ?? "other");
}
