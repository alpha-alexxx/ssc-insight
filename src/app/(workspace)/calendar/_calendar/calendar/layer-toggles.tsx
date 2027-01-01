"use client";
import { cn } from "@/components/ui/class-names";
import {
  CALENDAR_LAYERS,
  type CalendarLayer,
  type EntryCounts,
} from "@/features/study-plan/calendar-entries";
import { LAYER_META } from "./visuals";

/**
 * The four layer toggles.
 *
 * Deliberately **inline**, not a popover or dropdown: every overlay in this app
 * portals at z-50, so a popover opened beside a drawer would fight the drawer's
 * focus trap. The toggles sit in the toolbar and are always reachable.
 *
 * The last visible layer cannot be turned off — an empty calendar reads as a
 * broken calendar, and there is no "show all" recovery gesture that a
 * first-time user would find.
 *
 * Each toggle carries its layer's swatch — the same form the month cells and
 * the ledger rows draw — so the grid explains itself and no second key row is
 * needed. Only the two date states keep a short key under the surface.
 *
 * Hairline rebuild: the toggles are token-composed pill buttons that keep the
 * aria-pressed semantics (a multi-select, not a radiogroup). Four labels do not
 * fit one 375px row, so they fold to a 2×2 block below 420px of toolbar width
 * and become one inline row from `lg`.
 */
export function LayerToggles({
  layers,
  totals,
  onToggle,
}: {
  layers: readonly CalendarLayer[];
  /** Counts across the visible window, so each toggle says what it hides. */
  totals: EntryCounts;
  onToggle: (layer: CalendarLayer, next: boolean) => void;
}) {
  const on = new Set(layers);

  const countFor = (layer: CalendarLayer): number =>
    layer === "plan"
      ? totals.plan.total
      : layer === "plans"
        ? totals.plans.total
        : layer === "tasks"
          ? totals.tasks.total
          : totals.mocks;

  return (
    <div
      role="group"
      aria-label="Calendar layers"
      className="grid w-full grid-cols-2 gap-1 @min-[420px]:grid-cols-4 @lg/cal-toolbar:inline-flex @lg/cal-toolbar:w-auto @lg/cal-toolbar:flex-none [&>button]:min-w-0 [&>button]:flex-1 @lg/cal-toolbar:[&>button]:flex-none"
    >
      {CALENDAR_LAYERS.map((layer) => {
        const active = on.has(layer);
        const last = active && layers.length === 1;
        const count = countFor(layer);
        return (
          <button
            key={layer}
            type="button"
            aria-pressed={active}
            disabled={last}
            title={last ? "Keep at least one layer visible" : undefined}
            onClick={() => onToggle(layer, !active)}
            className={cn(
              "inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-medium transition-colors duration-200",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
              last && "cursor-not-allowed opacity-70",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "inline-block h-3.5 w-2.5 shrink-0 rounded-[var(--radius-xs)]",
                LAYER_META[layer].swatch,
              )}
            />
            <span className="truncate">{LAYER_META[layer].label}</span>
            {count > 0 && (
              <span className="tabular-nums text-xs text-muted-foreground">{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
