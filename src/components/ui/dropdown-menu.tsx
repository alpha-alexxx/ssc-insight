"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui/class-names";
import {
  enterStyle,
  findFloatingPortal,
  themeVars,
  useDismiss,
  useFloating,
  usePresence,
  type Align,
  type Side,
} from "@/components/ui/floating";
import { MenuList, type MenuEntry } from "@/components/ui/menu-list";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * DROPDOWN MENU: actions behind a button
 *
 *   open     the menu rises off the trigger out of a blur, from
 *            the point on the trigger nearest to it; it flips
 *            above when there's no room below
 *   move     one highlight glides between rows
 *   pick     the menu closes and focus goes back to the trigger;
 *            checkbox rows draw their tick and stay open
 *
 * Opening from the keyboard (Enter, Space, ↓) focuses the first
 * row; ↑ focuses the last. Escape or a press outside closes it.
 * ───────────────────────────────────────────────────────── */

export type { MenuEntry } from "@/components/ui/menu-list";

export interface DropdownMenuSummary {
  identity: {
    name: string;
    secondary?: string;
    media: React.ReactNode;
  };
  state?: "ready" | "loading" | "unavailable";
  metrics?: readonly {
    id: string;
    label?: string;
    value?: React.ReactNode;
    detail?: React.ReactNode;
    progress?: {
      value: number;
      label: string;
      tone?: "primary" | "warning";
    };
  }[];
  unavailableLabel?: string;
  unavailableDescription?: string;
}

function DropdownMenuSummaryView({ summary }: { summary: DropdownMenuSummary }) {
  const state = summary.state ?? "ready";
  const metrics = summary.metrics ?? [];
  const firstMetric = metrics[0];
  const lastMetric = metrics.at(-1);
  const startsWithDetailOnly = Boolean(
    firstMetric?.detail && !firstMetric.label && !firstMetric.value,
  );
  const endsWithDetailOnly = Boolean(lastMetric?.detail && !lastMetric.label && !lastMetric.value);

  return (
    <section
      data-dropdown-summary=""
      data-summary-state={state}
      aria-label="Account overview"
      className={cn(
        "border-b border-border bg-popover px-grouped pt-related",
        endsWithDetailOnly ? "pb-0" : "pb-grouped",
      )}
    >
      <div className="flex min-w-0 items-center gap-related">
        {summary.identity.media}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold leading-tight text-foreground">
            {summary.identity.name}
          </span>
          {summary.identity.secondary ? (
            <span className="mt-attached block truncate text-xs leading-tight text-muted-foreground">
              {summary.identity.secondary}
            </span>
          ) : null}
        </span>
      </div>

      {state === "loading" ? (
        <div
          role="status"
          aria-label="Loading study overview"
          className="mt-grouped flex flex-col gap-related border-t border-border pt-related"
        >
          <div className="flex items-center justify-between gap-related">
            <Skeleton width={66} height={10} />
            <Skeleton width={34} height={12} />
          </div>
          <Skeleton height={4} />
          <div className="flex items-center justify-between gap-related">
            <Skeleton width={54} height={10} />
            <Skeleton width={32} height={12} />
          </div>
          <Skeleton height={4} />
        </div>
      ) : state === "unavailable" ? (
        <div
          role="note"
          className="mt-grouped border-t border-border pt-related text-xs leading-relaxed text-muted-foreground"
        >
          <p className="font-semibold text-foreground">
            {summary.unavailableLabel ?? "Summary unavailable"}
          </p>
          <p className="mt-attached">
            {summary.unavailableDescription ??
              "Plan, storage, and todo figures will return when they can be read."}
          </p>
        </div>
      ) : metrics.length ? (
        <div
          className={cn(
            "mt-grouped border-t border-border",
            startsWithDetailOnly ? "pt-0" : "pt-attached",
          )}
        >
          {metrics.map((metric, index) => {
            const detailOnly = Boolean(metric.detail && !metric.label && !metric.value);
            const last = index === metrics.length - 1;
            return (
              <div
                key={metric.id}
                data-dropdown-summary-metric={metric.id}
                className={cn(
                  index > 0 && "border-t border-border",
                  detailOnly ? (index > 0 ? "pt-related" : "pt-0") : "py-related",
                  detailOnly && !last && "pb-related",
                  detailOnly && last && "pb-0",
                )}
              >
                {metric.label || metric.value ? (
                  <div className="flex items-baseline justify-between gap-related">
                    <span className="text-xs font-medium text-muted-foreground">
                      {metric.label}
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                      {metric.value}
                    </span>
                  </div>
                ) : null}
                {metric.progress ? (
                  <Progress
                    value={metric.progress.value}
                    tone={metric.progress.tone ?? "primary"}
                    showValue={false}
                    ariaLabel={metric.progress.label}
                    className="mt-attached [&>div]:h-0.5"
                  />
                ) : null}
                {metric.detail ? (
                  <p
                    className={cn(
                      "text-xs leading-tight text-muted-foreground",
                      !detailOnly && "mt-attached",
                    )}
                  >
                    {metric.detail}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

export interface DropdownMenuProps {
  /** The button that opens it. It gets aria-haspopup, aria-expanded and the click. */
  trigger: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  /** Layout for the inline anchor wrapped around the trigger. */
  triggerClassName?: string;
  items: MenuEntry[];
  /** Read-only account context above the actions, outside the keyboard menu sequence. */
  summary?: DropdownMenuSummary;
  side?: Side;
  align?: Align;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Accessible name of the menu. */
  label?: string;
  /** Optional physical target layout for this menu's existing rows. */
  rowClassName?: string;
  /** Minimum width in px; never narrower than the trigger. */
  minWidth?: number;
}

export function DropdownMenu({
  trigger,
  triggerClassName,
  items,
  rowClassName,
  summary,
  side = "bottom",
  align = "start",
  open: controlled,
  onOpenChange,
  label,
  minWidth = 200,
}: DropdownMenuProps) {
  const reduced = useInteractionReducedMotion();
  const anchor = React.useRef<HTMLSpanElement>(null);
  const surface = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState(false);
  const [focusOn, setFocusOn] = React.useState<"first" | "last" | "none">("none");
  const open = controlled ?? own;
  const { mounted, shown } = usePresence(open, 180);
  const [vars, setVars] = React.useState<React.CSSProperties>({});
  const id = React.useId();
  const triggerId = React.useId();

  const setOpen = (next: boolean, refocus = false) => {
    if (controlled === undefined) setOwn(next);
    onOpenChange?.(next);
    // By id rather than a ref: this runs from handlers that are created while rendering.
    if (!next && refocus) document.getElementById(trigger.props.id ?? triggerId)?.focus();
  };

  useDismiss(open, (reason) => setOpen(false, reason === "escape"), [anchor, surface]);

  const [width, setWidth] = React.useState(minWidth);
  // Resolved once per open, outside render: inside an open native <dialog>
  // (the phone nav Sheet) the menu must join that top layer — portalled to
  // the body it would render underneath and every tap would look dead. The
  // floating hook waits for the portal target so its first measure sees the
  // mounted surface.
  const [portalEl, setPortalEl] = React.useState<Element | null>(null);
  React.useLayoutEffect(() => {
    setPortalEl(mounted ? findFloatingPortal(anchor.current) : null);
  }, [mounted]);
  const place = useFloating({
    open: mounted && !!portalEl,
    anchor,
    floating: surface,
    side,
    align,
    offset: 6,
  });
  React.useLayoutEffect(() => {
    if (!mounted) return;
    setVars(themeVars(anchor.current));
    setWidth(Math.max(minWidth, anchor.current?.offsetWidth ?? 0));
  }, [mounted, minWidth]);

  return (
    <>
      <span ref={anchor} className={cn("inline-flex", triggerClassName)}>
        {React.cloneElement(trigger, {
          id: trigger.props.id ?? triggerId,
          "aria-haspopup": "menu",
          "aria-expanded": open,
          "aria-controls": open ? id : undefined,
          onClick: (e: React.MouseEvent<HTMLElement>) => {
            trigger.props.onClick?.(e);
            setFocusOn(e.detail === 0 ? "first" : "none");
            setOpen(!open);
          },
          onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
            trigger.props.onKeyDown?.(e);
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setFocusOn(e.key === "ArrowDown" ? "first" : "last");
              setOpen(true);
            }
          },
        })}
      </span>
      {mounted &&
        portalEl &&
        createPortal(
          <div
            ref={surface}
            id={id}
            className="fixed left-0 top-0 z-[var(--z-popover)] overflow-hidden rounded-[var(--radius-floating)] bg-popover text-popover-foreground shadow-[0_0_0_1px_var(--border)]"
            style={{
              ...vars,
              left: place.x,
              top: place.y,
              minWidth: width,
              transformOrigin: place.origin,
              ...enterStyle(shown, place.side, reduced),
            }}
          >
            {summary ? <DropdownMenuSummaryView summary={summary} /> : null}
            <MenuList
              items={items.map((item) =>
                "id" in item && rowClassName ? { ...item, className: rowClassName } : item,
              )}
              label={label}
              autoFocus={focusOn}
              onClose={() => setOpen(false, true)}
            />
          </div>,
          portalEl,
        )}
    </>
  );
}

export default DropdownMenu;
