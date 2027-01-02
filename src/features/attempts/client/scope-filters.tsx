"use client";
import { PlainIcon, type IconName } from "@/components/ui/icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { MultiSelect } from "@/components/ui/multi-select";
import { DateRangeFilter } from "@/features/attempts/client/date-range-filter";
import { LiquidTabs } from "@/components/ui/liquid-tabs";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import {
  SUBJECTS,
  subjectIds,
  type DashboardScope,
  type Filters,
  type SubjectId,
} from "@/features/attempts/domain";
import { DEFAULT_SCOPE } from "@/platform/filters-url";
import { cn } from "@/components/ui/class-names";

/**
 * The analytical control row, shared by `/performance` and the record views.
 *
 * Two ways to read "which mocks am I looking at", and they must not be
 * confused:
 *
 *  - `mode="scope"` (`/performance`) — the four tabs pick an ANALYTICAL
 *    SCOPE. One saved full mock yields one point, four subject points or two
 *    section points depending on the scope; it is never four mocks. Drives
 *    `setScope`.
 *  - `mode="type"` (`/history`, `/compare`) — the same four labels act as a
 *    RECORD FILTER over the paged list. Drives `changeFilter("type", …)`.
 *
 * One component so the two surfaces cannot drift apart visually; the mode
 * makes the different meaning explicit rather than hiding it behind a
 * `view === "dashboard"` branch.
 */

const SCOPES: { id: DashboardScope; label: string; icon: IconName }[] = [
  { id: "full", label: "Full mocks", icon: "file" },
  { id: "subject", label: "Subject wise", icon: "book" },
  { id: "sectional", label: "Sectional wise", icon: "layers" },
  { id: "all", label: "All mocks", icon: "history" },
];

export function ScopeFilters({
  mode,
  scope,
  setScope,
  filters,
  setFilters,
  changeFilter,
  platforms,
  onReset,
}: {
  mode: "scope" | "type";
  scope: DashboardScope;
  setScope: (scope: DashboardScope) => void;
  filters: Filters;
  /** Function-form-only filter writer; resets the paged lists' pages. */
  setFilters: (updater: (prev: Filters) => Filters) => void;
  changeFilter: (key: keyof Filters, value: string) => void;
  platforms: string[];
  /** Clears the non-scope filters; only rendered when something is active. */
  onReset?: () => void;
}) {
  const examScope = useExamScope();
  const activeExam = examScope.exams
    ? examScope.exams.builtIn.find((exam) => exam.id === examScope.activeExamId)
    : null;
  const tiers = activeExam?.tiers ?? [];
  // Every control in this row counts as "a filter the reader can undo" —
  // including the type tab (mode="type") and, on /performance, the scope tab —
  // so the Reset row never hides while a selection of any kind is active.
  const scopeActive = mode === "scope" && scope !== DEFAULT_SCOPE;
  const typeActive = mode === "type" && (filters.type ?? "all") !== "all";
  const filterActive = !!(
    scopeActive ||
    typeActive ||
    filters.platform?.length ||
    (filters.from ?? "") ||
    (filters.to ?? "") ||
    (mode === "type" && filters.subject?.length) ||
    (mode === "type" && filters.tier && filters.tier !== "all")
  );

  const resetAll = () => {
    onReset?.();
    if (mode === "scope") setScope(DEFAULT_SCOPE);
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
        {/* The four options render as the house LiquidTabs strip (same family
            as the sidebar drop and the Settings mobile rail): the liquid drop
            carries the selection, and where four labels cannot fit — narrow
            phones — the strip scrolls and auto-centres the active tab. */}
        <LiquidTabs
          label={mode === "scope" ? "Analytical scope" : "Filter by mock type"}
          size="sm"
          value={mode === "scope" ? scope : (filters.type ?? "all")}
          onValueChange={(next) =>
            mode === "scope" ? setScope(next as DashboardScope) : changeFilter("type", next)
          }
          tabs={SCOPES.map((option) => ({
            value: option.id,
            label: option.label,
            icon: <PlainIcon name={option.icon} size={14} />,
          }))}
        />
        {/* Multi-check filters: several platforms / subjects OR together, an
            empty selection means all, and the pill names up to two choices
            before rolling a count. Writes go through the function-form writer
            so a toggle also resets the paged lists' pages. */}
        <MultiSelect
          label="Filter by platform"
          hideLabel
          placeholder="All platforms"
          disabled={!platforms.length}
          className="w-full min-[420px]:w-auto sm:max-w-[11.5rem]"
          options={platforms.map((platform) => ({
            value: platform,
            label: platform,
          }))}
          value={filters.platform ?? []}
          onValueChange={(platform) =>
            setFilters((f) => ({
              ...f,
              platform: platform.length ? platform : undefined,
            }))
          }
        />
        {mode === "type" && (
          <MultiSelect
            label="Filter by subject"
            hideLabel
            placeholder="All subjects"
            className="w-full min-[420px]:w-auto sm:max-w-[11.5rem]"
            options={subjectIds.map((id) => ({
              value: id,
              label: SUBJECTS[id].short,
            }))}
            value={filters.subject ?? []}
            onValueChange={(subject) =>
              setFilters((f) => ({
                ...f,
                subject: subject.length ? subject : undefined,
              }))
            }
          />
        )}
        {tiers.length > 1 && mode === "type" && (
          <Select
            label="Filter by tier"
            hideLabel
            className="w-full sm:w-auto sm:max-w-[11.5rem]"
            value={filters.tier ?? "all"}
            onValueChange={(value) => changeFilter("tier", value)}
            options={[
              { value: "all", label: "All tiers" },
              ...tiers.map((tier) => ({
                value: tier.id,
                label: tier.label,
              })),
            ]}
          />
        )}
        <div
          className={cn(
            "flex min-h-9 items-center",
            "[&>*]:w-full sm:[&>*]:w-auto",
            mode === "type" && "max-sm:col-span-2",
          )}
        >
          <DateRangeFilter
            from={filters.from ?? ""}
            to={filters.to ?? ""}
            onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
          />
        </div>
      </div>
      {/* Active filters stay visible and reversible: a figure the user cannot
          explain is worse than no figure. */}
      {filterActive && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
          <span>Filtered</span>
          {(
            [
              scopeActive
                ? {
                    key: "scope",
                    label: `scope: ${SCOPES.find((option) => option.id === scope)?.label ?? scope}`,
                    clear: () => setScope(DEFAULT_SCOPE),
                  }
                : null,
              typeActive
                ? {
                    key: "type",
                    label: `type: ${
                      SCOPES.find((option) => option.id === (filters.type ?? "all"))?.label ??
                      filters.type
                    }`,
                    clear: () => changeFilter("type", "all"),
                  }
                : null,
              filters.platform?.length
                ? {
                    key: "platform",
                    label: filters.platform.join(", "),
                    clear: () => setFilters((f) => ({ ...f, platform: undefined })),
                  }
                : null,
              filters.from
                ? {
                    key: "from",
                    label: `from ${filters.from}`,
                    clear: () => setFilters((f) => ({ ...f, from: "" })),
                  }
                : null,
              filters.to
                ? {
                    key: "to",
                    label: `to ${filters.to}`,
                    clear: () => setFilters((f) => ({ ...f, to: "" })),
                  }
                : null,
              mode === "type" && filters.subject?.length
                ? {
                    key: "subject",
                    label: filters.subject
                      .map((id) => SUBJECTS[id as SubjectId]?.short ?? id)
                      .join(", "),
                    clear: () => setFilters((f) => ({ ...f, subject: undefined })),
                  }
                : null,
              mode === "type" && filters.tier && filters.tier !== "all"
                ? {
                    key: "tier",
                    label: tiers.find((t) => t.id === filters.tier)?.label ?? filters.tier,
                    clear: () => changeFilter("tier", "all"),
                  }
                : null,
            ] as ({ key: string; label: string; clear: () => void } | null)[]
          )
            .filter((item): item is { key: string; label: string; clear: () => void } =>
              Boolean(item),
            )
            .map((item) => (
              <Badge key={item.key} tone="neutral" size="sm" className="gap-1 pr-1">
                <span>{item.label}</span>
                <button
                  type="button"
                  onClick={item.clear}
                  aria-label={`Remove ${item.label} filter`}
                  className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:size-7"
                >
                  <PlainIcon name="close" size={10} />
                </button>
              </Badge>
            ))}
          {onReset && (
            <Button variant="link" size="sm" onClick={resetAll}>
              Reset
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
