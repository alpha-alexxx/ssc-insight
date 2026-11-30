"use client";

import { memo } from "react";
import { Badge, type BadgeTone } from "@/components/badge";
import { Checkbox } from "@/components/checkbox";
import { PlainIcon, type IconName } from "@/components/icon";
import { cn } from "@/lib/utils";
import type { ErrorLogItem } from "@/lib/error-log-core";

interface ErrorLogTableProps {
  items: ErrorLogItem[];
  selectedIds: string[];
  onSelectToggle: (id: string) => void;
  onSelectAll: () => void;
  allSelected: boolean;
  someSelected: boolean;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  onOpenDetail: (id: string) => void;
  isResolving: boolean;
  isDeleting: boolean;
  formatDate: (value: string) => string;
}

const SEVERITY_TONES: Record<string, BadgeTone> = {
  fatal: "danger",
  error: "danger",
  warning: "warning",
};

const TYPE_ICONS: Record<string, IconName> = {
  server: "layers",
  client: "dashboard",
  api: "compare",
};

const TYPE_LABELS: Record<string, string> = {
  server: "Server",
  client: "Client",
  api: "API",
};

/**
 * The desktop grid, shared by the header and every row so the columns line up
 * without a table element (the workspace's dense-list grammar is divs + grid).
 * Below `md` the same content is rendered as a stacked card instead — seven
 * columns cannot survive 375px, and truncating the message to nothing is worse
 * than folding the row.
 */
const ROW_GRID =
  "grid grid-cols-[auto_minmax(0,6rem)_minmax(0,5.5rem)_minmax(0,8rem)_minmax(0,1fr)_minmax(0,10rem)_auto] items-center gap-3";

function SeverityBadge({ severity }: { severity: string }) {
  return (
    <Badge tone={SEVERITY_TONES[severity] ?? "neutral"} size="sm">
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </Badge>
  );
}

function TypeBadge({ type }: { type: string }) {
  return (
    <Badge
      tone="neutral"
      outline
      size="sm"
      icon={<PlainIcon name={TYPE_ICONS[type] ?? "help"} size={10} />}
    >
      {TYPE_LABELS[type] ?? type}
    </Badge>
  );
}

function CodeChip({ code }: { code: string | null }) {
  if (!code) return <span className="text-[11px] text-muted-foreground">—</span>;
  return (
    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
      {code}
    </code>
  );
}

/** Resolve + delete, identical in both layouts. */
function RowActions({
  item,
  onResolve,
  onDelete,
  isResolving,
  isDeleting,
}: {
  item: ErrorLogItem;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  isResolving: boolean;
  isDeleting: boolean;
}) {
  return (
    <span
      className="flex items-center justify-end gap-0.5"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => onResolve(item.id, !item.resolved)}
        disabled={isResolving}
        aria-label={item.resolved ? "Mark unresolved" : "Mark resolved"}
        title={item.resolved ? "Mark unresolved" : "Mark resolved"}
        className={cn(
          "grid size-9 place-items-center rounded-lg transition-colors disabled:opacity-40 md:size-8",
          item.resolved
            ? "text-success hover:bg-success/10"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
      >
        <PlainIcon name="check" size={15} />
      </button>
      <button
        type="button"
        onClick={() => onDelete(item.id)}
        disabled={isDeleting}
        aria-label="Delete entry"
        title="Delete entry"
        className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40 md:size-8"
      >
        <PlainIcon name="trash" size={15} />
      </button>
    </span>
  );
}

export const ErrorLogTable = memo(function ErrorLogTable({
  items,
  selectedIds,
  onSelectToggle,
  onSelectAll,
  allSelected,
  someSelected,
  onResolve,
  onDelete,
  onOpenDetail,
  isResolving,
  isDeleting,
  formatDate,
}: ErrorLogTableProps) {
  if (items.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]">
      {/* Header — desktop only. On phones the select-all lives in the toolbar;
          a header row of seven labels at 375px is unreadable. */}
      <div
        className={cn(
          ROW_GRID,
          "hidden border-b border-border bg-accent/30 px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground md:grid",
        )}
      >
        <Checkbox
          checked={someSelected ? "mixed" : allSelected}
          onCheckedChange={() => onSelectAll()}
          aria-label={allSelected ? "Clear selection" : "Select all on this page"}
          size="sm"
        />
        <span>Severity</span>
        <span>Type</span>
        <span>Code</span>
        <span>Message</span>
        <span className="text-right">Last seen</span>
        <span className="text-right">Actions</span>
      </div>

      {/* Phones: the select-all control, since the header hides. */}
      <div className="flex items-center justify-between border-b border-border bg-accent/30 px-3 py-2 md:hidden">
        <Checkbox
          checked={someSelected ? "mixed" : allSelected}
          onCheckedChange={() => onSelectAll()}
          label="Select all"
          size="sm"
        />
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {items.length} on this page
        </span>
      </div>

      <div className="divide-y divide-border">
        {items.map((item) => {
          const selected = selectedIds.includes(item.id);
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => onOpenDetail(item.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onOpenDetail(item.id);
                }
              }}
              aria-label={`Open details for ${item.message.slice(0, 60)}`}
              className={cn(
                "cursor-pointer transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none",
                item.resolved && "opacity-65",
              )}
            >
              {/* ── Phone: a stacked card ─────────────────────────── */}
              <div className="flex flex-col gap-2 px-3 py-3 md:hidden">
                <div className="flex items-start gap-2">
                  <span
                    className="pt-0.5"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Checkbox
                      checked={selected}
                      onCheckedChange={() => onSelectToggle(item.id)}
                      aria-label="Select this error"
                      size="sm"
                    />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    <SeverityBadge severity={item.severity} />
                    <TypeBadge type={item.type} />
                    <CodeChip code={item.code} />
                  </div>
                  <RowActions
                    item={item}
                    onResolve={onResolve}
                    onDelete={onDelete}
                    isResolving={isResolving}
                    isDeleting={isDeleting}
                  />
                </div>
                <p className="break-words font-mono text-[12.5px] leading-snug text-foreground">
                  {item.message}
                </p>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {item.occurrenceCount > 1 && (
                    <span className="mr-2">×{item.occurrenceCount} occurrences</span>
                  )}
                  {formatDate(item.lastSeenAt)}
                </p>
              </div>

              {/* ── md+: the ruled grid row ────────────────────────── */}
              <div className={cn(ROW_GRID, "hidden px-4 py-2.5 md:grid")}>
                <span onClick={(event) => event.stopPropagation()}>
                  <Checkbox
                    checked={selected}
                    onCheckedChange={() => onSelectToggle(item.id)}
                    aria-label="Select this error"
                    size="sm"
                  />
                </span>

                <span className="min-w-0">
                  <SeverityBadge severity={item.severity} />
                </span>

                <span className="min-w-0">
                  <TypeBadge type={item.type} />
                </span>

                <span className="min-w-0 truncate">
                  <CodeChip code={item.code} />
                </span>

                <span className="min-w-0">
                  <span className="block truncate font-mono text-[12px] text-foreground">
                    {item.message}
                  </span>
                  {item.occurrenceCount > 1 && (
                    <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                      ×{item.occurrenceCount} occurrences
                    </span>
                  )}
                </span>

                <span className="min-w-0 truncate text-right text-[12px] tabular-nums text-muted-foreground">
                  {formatDate(item.lastSeenAt)}
                </span>

                <RowActions
                  item={item}
                  onResolve={onResolve}
                  onDelete={onDelete}
                  isResolving={isResolving}
                  isDeleting={isDeleting}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export default ErrorLogTable;