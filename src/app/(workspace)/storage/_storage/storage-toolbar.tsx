"use client";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Icon } from "@/components/ui/icon";
import type { StorageViewQuery } from "@/features/storage/list-query";

// Color the Hairline indicator and checked label only inside Storage.
const activeSegment =
  "[&>span[aria-hidden]]:bg-primary [&_[aria-checked=true]]:text-primary-foreground";

const types = [
  { value: "all", label: "View all" },
  { value: "documents", label: "Documents" },
  { value: "sheet", label: "Spreadsheets" },
  { value: "pdf", label: "PDFs" },
  { value: "images", label: "Images" },
];
export function StorageToolbar({
  query,
  onChange,
  search,
  onSearch,
  view,
  onView,
  expanded,
  onExpand,
}: {
  query: StorageViewQuery;
  onChange: (next: StorageViewQuery) => void;
  search: string;
  onSearch: (next: string) => void;
  view: "grid" | "list";
  onView: (view: "grid" | "list") => void;
  expanded: boolean;
  onExpand: () => void;
}) {
  const active = query.kind.length === 1 ? query.kind[0] : query.kind.length ? "custom" : "all";
  const advanced =
    query.kindNot.length ||
    query.source.length ||
    query.sourceNot.length ||
    !types.some((t) => t.value === active) ||
    query.sort !== "newest";
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div className="order-2 flex max-w-full overflow-x-auto overflow-y-hidden [scrollbar-width:none] md:order-first [&::-webkit-scrollbar]:hidden">
        <SegmentedControl
          label="File type"
          className={"shrink-0 " + activeSegment}
          radius="rounded"
          options={
            types.some((t) => t.value === active)
              ? types
              : [...types, { value: active, label: "Custom" }]
          }
          value={active}
          onValueChange={(value) =>
            onChange({ ...query, kind: value === "all" ? [] : [value], kindNot: [] })
          }
        />
      </div>
      <div className="ml-auto flex min-w-0 flex-1 basis-[310px] items-center gap-2 md:max-w-[420px]">
        <div className="min-w-0 flex-1">
          <SearchInput
            shortcut={null}
            placeholder="Search files…"
            aria-label="Search files"
            value={search}
            onValueChange={onSearch}
            className="[&_input]:text-base md:[&_input]:text-[13px]"
          />
        </div>
        <Button
          variant={expanded || advanced ? "primary" : "outline"}
          size="icon"
          aria-label="Filters and sorting"
          title="Filters and sorting"
          aria-expanded={expanded}
          onClick={onExpand}
        >
          <Icon name="filter" size={15} />
        </Button>
        <SegmentedControl
          label="File layout"
          className={activeSegment}
          radius="rounded"
          options={[
            { value: "grid", label: <Icon name="dashboard" size={14} />, ariaLabel: "Grid view" },
            { value: "list", label: <Icon name="list" size={14} />, ariaLabel: "List view" },
          ]}
          value={view}
          onValueChange={(value) => onView(value === "grid" ? "grid" : "list")}
        />
      </div>
    </div>
  );
}
