"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { NumberRoll } from "@/components/ui/number-roll";
import { TextMorph } from "@/components/ui/text-morph";

/* ─────────────────────────────────────────────────────────
 * DATE RANGE PICKER: the range is one liquid band
 *
 *   open      the panel unfolds out of the pill's footprint:
 *             presets on one side, the month on the other
 *   pick      the first day you tap drops a dot; a band follows
 *             the pointer to wherever you'd end it, and a second
 *             dot rides along with it. The second tap sets it.
 *             The band is one shape per week, stretching between
 *             days, and the dots glide from day to day, so
 *             nothing lights up cell by cell
 *   presets   a highlight slides to the preset you choose; the
 *             band flows to its span and the label and the day
 *             count morph and roll to match
 *   month     ‹ and › slide the next month in from the side you
 *             went
 *   apply     the pill's label morphs to the new range; Cancel,
 *             Escape or a tap outside folds the panel back into
 *             the pill unchanged
 *
 * The days are a grid for the keyboard too: arrows, Home/End,
 * Page Up/Down for months, Enter to pick.
 * ───────────────────────────────────────────────────────── */

export interface DateRange {
  start: Date;
  end: Date;
}

export interface DateRangePreset {
  label: string;
  range: (today: Date) => DateRange;
}

export interface DateRangePickerProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "onChange" | "defaultValue" | "children"
> {
  value?: DateRange | null;
  defaultValue?: DateRange | null;
  onValueChange?: (range: DateRange) => void;
  /** Shortcuts down the side; pass [] for none. */
  presets?: DateRangePreset[];
  /** Days before or after these can't be picked. */
  min?: Date;
  max?: Date;
  /** Count days (analytics) or nights (stays, which need at least one). */
  unit?: "days" | "nights";
  /** Weeks start on Monday (1) or Sunday (0). */
  weekStartsOn?: 0 | 1;
  locales?: string | string[];
  placeholder?: string;
  /** Line the panel up with the pill's left or right edge. */
  align?: "start" | "end";
  /** Optional button composition; the picker supplies its opening, focus and ARIA wiring. */
  trigger?: React.ReactElement<React.ComponentPropsWithRef<"button">>;
  /** Names the dialog when a composition supplies its own visible heading. */
  panelLabel?: string;
  /** Content above the calendar, reading the same unconfirmed draft. */
  renderPanel?: (context: { draft: DateRange | null; close: () => void }) => React.ReactNode;
  /** Content below the calendar and above the shared Cancel/Apply actions. */
  footer?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Disables the trigger, e.g. while an AI draft is being generated. */
  disabled?: boolean;
  /** Portal into a native modal when the trigger lives in a scrolling body. */
  portal?: boolean;
  /** Renders a Clear action (while a range is set) that hands the filter back to "no range"; the caller owns what null means. */
  onClear?: () => void;
}

const EASE = "cubic-bezier(0.16,1,0.3,1)";
const pxToRem = (pixels: number) => `${pixels / 16}rem`;

const THROW = "cubic-bezier(0.34,1.36,0.64,1)";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";
const GLIDE = 340;
/** The gap between a day's dot and its cell, in CSS. */
const INSET = "calc((var(--cell) - var(--dot)) / 2)";

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monthOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const same = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
const order = (a: Date, b: Date): DateRange =>
  a <= b ? { start: day(a), end: day(b) } : { start: day(b), end: day(a) };
const span = (r: DateRange) =>
  Math.round((day(r.end).getTime() - day(r.start).getTime()) / 86_400_000) + 1;
/** The same day of the month n months on, kept inside that month. */
const shiftMonth = (d: Date, n: number) => {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
};

export const DATE_RANGE_PRESETS: DateRangePreset[] = [
  { label: "Today", range: (t) => ({ start: t, end: t }) },
  { label: "Last 7 days", range: (t) => ({ start: addDays(t, -6), end: t }) },
  { label: "Last 30 days", range: (t) => ({ start: addDays(t, -29), end: t }) },
  {
    label: "This month",
    range: (t) => ({ start: new Date(t.getFullYear(), t.getMonth(), 1), end: t }),
  },
  {
    label: "Last month",
    range: (t) => ({
      start: new Date(t.getFullYear(), t.getMonth() - 1, 1),
      end: new Date(t.getFullYear(), t.getMonth(), 0),
    }),
  },
  { label: "This year", range: (t) => ({ start: new Date(t.getFullYear(), 0, 1), end: t }) },
];

const todayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
let cachedTodayKey = "";
let cachedToday = day(new Date());
const todaySnapshot = () => {
  const now = day(new Date());
  const key = todayKey(now);
  if (key !== cachedTodayKey) {
    cachedTodayKey = key;
    cachedToday = now;
  }
  return cachedToday;
};
const serverToday = day(new Date());
const subscribeToday = (onChange: () => void) => {
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
};

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );

/** Six weeks of days for the month, starting on the week's first day. */
function weeksOf(month: Date, weekStartsOn: number) {
  const lead = (month.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(month, -lead);
  return Array.from({ length: 6 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)),
  );
}

/**
 * The panel's mount point. With `portal`, it renders into the closest native
 * dialog when there is one (the AI composer's centered dialog), and into
 * `document.body` otherwise — a fixed-position panel that escapes clipping
 * ancestors like /performance's overflow-hidden filter card.
 */
function PickerPortal({ children, dialog }: { children: React.ReactNode; dialog: boolean }) {
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  return (
    <>
      <span
        ref={(node) => setHost(dialog ? (node?.closest("dialog") ?? document.body) : null)}
        hidden
        aria-hidden="true"
      />
      {dialog ? (host ? createPortal(children, host) : null) : children}
    </>
  );
}

function Dot({
  row,
  col,
  reduced,
  light,
}: {
  row: number;
  col: number;
  reduced: boolean;
  light: boolean;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (reduced) return;
    ref.current?.animate(
      [
        { transform: "scale(0.5)", opacity: 0 },
        { transform: "scale(1)", opacity: 1 },
      ],
      { duration: 300, easing: THROW },
    );
  }, [reduced]);
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`absolute rounded-full ${light ? "bg-primary/80" : "bg-primary"}`}
      style={{
        left: `calc(var(--cell) * ${col} + ${INSET})`,
        top: `calc(var(--cell) * ${row} + ${INSET})`,
        width: "var(--dot)",
        height: "var(--dot)",
        transition: reduced
          ? "none"
          : `left ${GLIDE}ms ${EASE}, top ${GLIDE}ms ${EASE}, background-color 200ms`,
      }}
    />
  );
}

type DateRangePanelProps = {
  render: NonNullable<DateRangePickerProps["renderPanel"]>;
  draft: DateRange | null;
  close: () => void;
};

/** A component boundary keeps event closures out of render-time callback evaluation. */
function DateRangePanel({ render, draft, close }: DateRangePanelProps) {
  return render({ draft, close });
}

export function DateRangePicker({
  value,
  defaultValue = null,
  onValueChange,
  presets = DATE_RANGE_PRESETS,
  min,
  max,
  unit = "days",
  weekStartsOn = 1,
  locales,
  placeholder = "Pick dates",
  align = "start",
  trigger,
  panelLabel = "Choose dates",
  renderPanel,
  footer,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  disabled = false,
  portal = false,
  onClear,
  className = "",
  ...props
}: DateRangePickerProps) {
  const reduced = useReducedMotion();
  const id = React.useId();
  /* Follow the real day boundary instead of freezing "today" at mount. */
  const today = React.useSyncExternalStore(subscribeToday, todaySnapshot, () => serverToday);
  const [own, setOwn] = React.useState<DateRange | null>(defaultValue);
  const committed = value === undefined ? own : value;
  const [phase, setPhase] = React.useState<"closed" | "opening" | "open" | "closing">(() =>
    (openProp ?? defaultOpen) ? "open" : "closed",
  );
  const [draft, setDraft] = React.useState<DateRange | null>(
    () => committed && order(committed.start, committed.end),
  );
  const [anchor, setAnchor] = React.useState<Date | null>(null);
  const [hover, setHover] = React.useState<Date | null>(null);
  const [month, setMonth] = React.useState(() => monthOf(committed?.end ?? today));
  const [focusDay, setFocusDay] = React.useState<Date>(() => day(committed?.end ?? today));
  const [frame, setFrame] = React.useState({ shift: 0, left: 0, right: 0, max: 0 });
  const [position, setPosition] = React.useState({ top: 0, left: 0 });
  const [mark, setMark] = React.useState({ x: 0, y: 0, w: 0, h: 0, on: false, slide: false });
  const [announce, setAnnounce] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const gridRef = React.useRef<HTMLDivElement>(null);
  const presetRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const dayRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const focusGrid = React.useRef(false);
  const isOpen = phase === "open" || phase === "opening";
  const mounted = phase !== "closed";
  const nights = unit === "nights";
  const lo = min ? day(min) : null;
  const hi = max ? day(max) : null;
  const blocked = (d: Date) => Boolean((lo && d < lo) || (hi && d > hi));

  const fmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(locales ?? "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    [locales],
  );
  const longFmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(locales ?? "en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [locales],
  );
  const label = (r: DateRange | null) =>
    r
      ? same(r.start, r.end)
        ? fmt.format(r.start)
        : fmt.formatRange(r.start, r.end)
      : placeholder;
  const monthTitle = new Intl.DateTimeFormat(locales ?? "en-GB", {
    month: "long",
    year: "numeric",
  }).format(month);
  const weekdays = React.useMemo(() => {
    const narrow = new Intl.DateTimeFormat(locales ?? "en-GB", { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, i) =>
      narrow.format(new Date(2024, 0, 7 + i + weekStartsOn)),
    ); // 7 Jan 2024 was a Sunday
  }, [locales, weekStartsOn]);
  const weeks = React.useMemo(() => weeksOf(month, weekStartsOn), [month, weekStartsOn]);

  const begin = () => {
    setDraft(committed && order(committed.start, committed.end));
    setAnchor(null);
    setHover(null);
    setMonth(monthOf(committed?.end ?? today));
    setFocusDay(day(committed?.end ?? today));
    setPhase("opening");
  };
  const end = () => setPhase((p) => (p === "closed" ? p : "closing"));
  const request = (next: boolean, returnFocus = true) => {
    if (openProp === undefined) (next ? begin : end)();
    onOpenChange?.(next);
    if (!next && returnFocus) triggerRef.current?.focus();
  };

  // Controlled: follow the open prop as soon as it changes.
  const [seenOpenProp, setSeenOpenProp] = React.useState(openProp);
  if (openProp !== seenOpenProp) {
    setSeenOpenProp(openProp);
    if (openProp && !isOpen) begin();
    if (openProp === false && isOpen) end();
  }

  // Inline panels respect their clipping container. A modal portal instead sits
  // inside the native dialog and is positioned above the trigger so the body's
  // scrollport never clips the calendar.
  const place = React.useCallback(() => {
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    if (!panel || !trigger) return;
    const t = trigger.getBoundingClientRect();
    const edge = 8;
    let lo = 0;
    let hi = window.innerWidth;
    if (!portal) {
      for (
        let el = rootRef.current?.parentElement;
        el && el !== document.body;
        el = el.parentElement
      ) {
        if (getComputedStyle(el).overflowX === "visible") continue;
        const r = el.getBoundingClientRect();
        lo = Math.max(lo, r.left);
        hi = Math.min(hi, r.right);
      }
    }
    const max = Math.max(0, hi - lo - edge * 2);
    panel.style.maxWidth = `${max}px`;
    const p = panel.getBoundingClientRect();
    if (portal) {
      // Fixed to the viewport, so clipping ancestors cannot touch it, and
      // centred on the page (clamped to the window): below the trigger when
      // the panel fits, otherwise above it. Portal mode never touches
      // frame.left/right, so the placing effect re-runs on every render while
      // open — the functional update must bail on unchanged coordinates or
      // this becomes an update-depth loop.
      const below = t.bottom + p.height + 8 <= window.innerHeight - edge;
      const top = below ? t.bottom + 8 : Math.max(edge, t.top - p.height - 8);
      const left = Math.max(edge, (window.innerWidth - p.width) / 2);
      setPosition((prev) => (prev.top === top && prev.left === left ? prev : { top, left }));
      return;
    }
    // Use the trigger's actual edge, never the trigger's saved opening clip.
    // The latter shifts the panel again on a remeasure and moves days away
    // from the browser's measured hit target between the two range clicks.
    let shift = 0;
    if (t.left + p.width > hi - edge) shift = hi - edge - p.width - t.left;
    if (t.left + shift < lo + edge) shift = lo + edge - t.left;
    const left = t.left + shift;
    setFrame({
      shift,
      max,
      left: Math.max(0, t.left - left),
      right: Math.max(0, left + p.width - t.right),
    });
  }, [portal]);
  React.useLayoutEffect(() => {
    if (isOpen && (phase === "opening" || (frame.left === 0 && frame.right === 0))) place();
  }, [isOpen, phase, place, frame.left, frame.right]);
  React.useEffect(() => {
    if (!mounted) return;
    window.addEventListener("resize", place);
    const dialog = portal ? rootRef.current?.closest("dialog") : null;
    dialog?.addEventListener("scroll", place, true);
    // A body portal floats on fixed viewport coordinates: any scroll moves
    // the trigger out from under it, so follow every scroll while open.
    const bodyPortal = portal && !dialog;
    if (bodyPortal) window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      dialog?.removeEventListener("scroll", place, true);
      if (bodyPortal) window.removeEventListener("scroll", place, true);
    };
  }, [mounted, place, portal]);

  // Opening grows the panel on the next frame; closing folds it back, then unmounts it.
  React.useEffect(() => {
    if (phase === "opening") {
      let inner = 0;
      const outer = requestAnimationFrame(
        () => (inner = requestAnimationFrame(() => setPhase("open"))),
      );
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    if (phase === "closing") {
      const timer = window.setTimeout(() => setPhase("closed"), reduced ? 0 : 240);
      return () => window.clearTimeout(timer);
    }
  }, [phase, reduced]);

  React.useEffect(() => {
    if (!mounted) return;
    const onDown = (e: PointerEvent) => {
      if (
        !rootRef.current?.contains(e.target as Node) &&
        !panelRef.current?.contains(e.target as Node)
      ) {
        request(false, false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  });

  // Keyboard moves (and opening from the pill) put focus on the day; clicks elsewhere leave it alone.
  React.useEffect(() => {
    if (phase !== "open" || !focusGrid.current) return;
    focusGrid.current = false;
    dayRefs.current.get(focusDay.toDateString())?.focus({ preventScroll: true });
  }, [focusDay, phase, month]);

  const showMonth = (target: Date) => {
    const next = monthOf(target);
    const dir = Math.sign(next.getTime() - month.getTime());
    if (!dir) return;
    setMonth(next);
    if (reduced) return;
    gridRef.current?.animate(
      [
        { transform: `translateX(${dir * 1.25}rem)`, opacity: 0, filter: "blur(0.25rem)" },
        { transform: "none", opacity: 1, filter: "blur(0)" },
      ],
      { duration: 380, easing: EASE },
    );
  };
  const step = (n: number) => {
    setFocusDay((d) => shiftMonth(d, n));
    showMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  };

  const pick = (d: Date) => {
    if (blocked(d)) return;
    if (!anchor) {
      setAnchor(d);
      setDraft({ start: d, end: d });
      return;
    }
    if (nights && same(anchor, d)) return; // a stay needs at least one night
    const r = order(anchor, d);
    setDraft(r);
    setAnchor(null);
    setHover(null);
    setAnnounce(label(r));
  };

  const choose = (p: DateRangePreset) => {
    const r = p.range(today);
    setDraft(r);
    setAnchor(null);
    setHover(null);
    setFocusDay(day(r.end));
    showMonth(r.end);
    setAnnounce(label(r));
  };

  const apply = () => {
    if (!draft) return;
    if (value === undefined) setOwn(draft);
    onValueChange?.(draft);
    request(false);
  };

  // What the band shows: the range being picked (first day to pointer), otherwise the draft.
  const band: DateRange | null = anchor && hover ? order(anchor, hover) : draft;
  const count = band ? span(band) - (nights ? 1 : 0) : 0;
  const ready = Boolean(draft) && !(nights && draft && same(draft.start, draft.end));
  const presetIndex = presets.findIndex((p) => {
    if (!draft || anchor) return false;
    const r = p.range(today);
    return same(r.start, draft.start) && same(r.end, draft.end);
  });

  // The preset highlight slides between presets; with none chosen it fades out where it is.
  React.useLayoutEffect(() => {
    if (!mounted) return;
    const el = presetRefs.current[presetIndex];
    setMark((m) =>
      el
        ? {
            x: el.offsetLeft,
            y: el.offsetTop,
            w: el.offsetWidth,
            h: el.offsetHeight,
            on: true,
            slide: m.on,
          }
        : { ...m, on: false, slide: false },
    );
    // In the narrow row of chips, scroll the chosen one into the middle.
    const row = el?.parentElement;
    if (el && row && row.scrollWidth > row.clientWidth)
      row.scrollTo({
        left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2,
        behavior: phase === "open" && !reduced ? "smooth" : "auto",
      });
  }, [presetIndex, mounted, phase, reduced]);

  const tabDay = weeks.some((w) => w.some((d) => same(d, focusDay) && !blocked(d)))
    ? focusDay
    : (weeks.flat().find((d) => !blocked(d)) ?? month);
  const onGridKey = (e: React.KeyboardEvent) => {
    const col = (focusDay.getDay() - weekStartsOn + 7) % 7;
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focusDay, -1),
      ArrowRight: () => addDays(focusDay, 1),
      ArrowUp: () => addDays(focusDay, -7),
      ArrowDown: () => addDays(focusDay, 7),
      Home: () => addDays(focusDay, -col),
      End: () => addDays(focusDay, 6 - col),
      PageUp: () => shiftMonth(focusDay, -1),
      PageDown: () => shiftMonth(focusDay, 1),
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = moves[e.key]();
    focusGrid.current = true;
    setFocusDay(next);
    if (anchor) setHover(next);
    showMonth(next);
  };

  const find = (d: Date) => {
    for (let r = 0; r < 6; r++)
      for (let c = 0; c < 7; c++) if (same(weeks[r][c], d)) return { r, c };
    return null;
  };
  const startAt = band ? find(band.start) : null;
  const endAt = band ? find(band.end) : null;
  const monthKey = `${month.getFullYear()}-${month.getMonth()}`;
  const prevOff = Boolean(lo && month <= monthOf(lo));
  const nextOff = Boolean(hi && month >= monthOf(hi));
  const closedClip = `inset(0 ${frame.right / 16}rem calc(100% - 2.25rem) ${frame.left / 16}rem round 1.125rem)`;

  const openFromTrigger = () => {
    focusGrid.current = true;
    request(!isOpen);
  };

  return (
    <div
      ref={rootRef}
      className={`relative inline-block ${className}`}
      {...props}
      onKeyDown={(e) => {
        props.onKeyDown?.(e);
        if (e.key !== "Escape" || !isOpen) return;
        e.stopPropagation();
        request(false);
      }}
    >
      {trigger ? (
        React.cloneElement(trigger, {
          ref: triggerRef,
          "aria-haspopup": "dialog",
          "aria-expanded": isOpen,
          "aria-controls": mounted ? `${id}-panel` : undefined,
          disabled: disabled || trigger.props.disabled,
          onClick: (event) => {
            trigger.props.onClick?.(event);
            if (!event.defaultPrevented) openFromTrigger();
          },
        })
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={mounted ? `${id}-panel` : undefined}
          disabled={disabled}
          onClick={openFromTrigger}
          className={`cursor-pointer inline-flex h-9 max-w-full items-center gap-2 rounded-full border border-border pr-2.5 pl-3 text-[0.8125rem] font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50 [@media(pointer:coarse)]:h-11 ${isOpen ? "bg-secondary" : "bg-background"} ${FOCUS}`}
        >
          <Icon name="calendar" size={16} className="size-4 shrink-0 text-muted-foreground" />
          <TextMorph className="truncate tabular-nums">{label(committed)}</TextMorph>
          <Icon
            name="chevronDown"
            size={14}
            className="size-3.5 shrink-0 text-muted-foreground"
            style={{
              transform: isOpen ? "rotate(180deg)" : "none",
              transition: reduced ? "none" : `transform 320ms ${EASE}`,
            }}
          />
        </button>
      )}

      {mounted && (
        <PickerPortal dialog={portal}>
          <div
            ref={panelRef}
            id={`${id}-panel`}
            role="dialog"
            aria-label={panelLabel}
            aria-hidden={!isOpen}
            inert={!isOpen}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !isOpen) return;
              event.stopPropagation();
              request(false);
            }}
            className={`@container z-50 rounded-[var(--radius-2xl)] border border-border bg-popover text-popover-foreground ${
              portal
                ? "fixed left-0 top-0 max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain"
                : `absolute top-full mt-2 ${align === "end" ? "right-0" : "left-0"}`
            } ${
              presets.length
                ? "w-[min(25rem,calc(100vw-1.5rem))] [@media(pointer:coarse)]:w-[min(28rem,calc(100vw-1.5rem))]"
                : "w-[min(18.25rem,calc(100vw-1.5rem))] [@media(pointer:coarse)]:w-[min(21rem,calc(100vw-1.5rem))]"
            }`}
            style={
              portal
                ? {
                    pointerEvents: isOpen ? undefined : "none",
                    top: position.top,
                    left: position.left,
                    clipPath:
                      phase === "open"
                        ? "inset(0 0 0 0 round 1rem)"
                        : "inset(0 0 100% 0 round 1rem)",
                    opacity: phase === "open" ? 1 : 0,
                    transition: reduced
                      ? "none"
                      : `clip-path ${phase === "closing" ? 240 : 440}ms ${EASE}, opacity 200ms ${EASE}`,
                  }
                : {
                    pointerEvents: isOpen ? undefined : "none",
                    translate: `${frame.shift / 16}rem 0`,
                    maxWidth: frame.max || undefined,
                    clipPath: phase === "open" ? "inset(0 0 0 0 round 1rem)" : closedClip,
                    opacity: phase === "open" ? 1 : 0,
                    transition: reduced
                      ? "none"
                      : phase === "closing"
                        ? `clip-path 240ms ${EASE}, opacity 180ms ${EASE} 40ms`
                        : `clip-path 440ms ${EASE}, opacity 200ms ${EASE}`,
                  }
            }
          >
            {renderPanel ? (
              <DateRangePanel render={renderPanel} draft={draft} close={() => request(false)} />
            ) : null}
            <div
              className={`grid p-2 [--cell:min(2.5rem,calc((100cqw_-_1.625rem)/7))] [--dot:calc(var(--cell)_-_0.375rem)] [@media(pointer:coarse)]:[--cell:min(2.75rem,calc((100cqw_-_1.625rem)/7))] [@media(pointer:coarse)]:[--dot:calc(var(--cell)_-_0.375rem)] ${
                presets.length
                  ? "@min-[24.375rem]:grid-cols-[7rem_1fr] @min-[24.375rem]:[--cell:2.25rem] @min-[24.375rem]:[@media(pointer:coarse)]:[--cell:2.75rem]"
                  : ""
              }`}
            >
              {presets.length > 0 && (
                <div
                  role="group"
                  aria-label="Presets"
                  className="relative -mx-2 flex gap-1 overflow-x-auto px-2 pb-2 pr-8 [mask-image:linear-gradient(to_right,transparent,black_0.625rem,black_calc(100%_-_2rem),transparent)] [scrollbar-width:none] @min-[24.375rem]:mx-0 @min-[24.375rem]:flex-col @min-[24.375rem]:overflow-visible @min-[24.375rem]:border-r @min-[24.375rem]:border-border @min-[24.375rem]:px-0 @min-[24.375rem]:pb-0 @min-[24.375rem]:pr-2 @min-[24.375rem]:[mask-image:none] [&::-webkit-scrollbar]:hidden"
                >
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-0 rounded-full bg-accent @min-[24.375rem]:rounded-[var(--radius-control)]"
                    style={{
                      transform: `translate(${pxToRem(mark.x)}, ${pxToRem(mark.y)})`,
                      width: mark.w,
                      height: mark.h,
                      opacity: mark.on ? 1 : 0,
                      transition: reduced
                        ? "none"
                        : `${mark.slide ? `transform 380ms ${EASE}, width 380ms ${EASE}, height 380ms ${EASE}, ` : ""}opacity 200ms ${EASE}`,
                    }}
                  />
                  {presets.map((p, i) => (
                    <button
                      key={p.label}
                      ref={(el) => {
                        presetRefs.current[i] = el;
                      }}
                      type="button"
                      aria-pressed={i === presetIndex}
                      onClick={() => choose(p)}
                      className={`cursor-pointer relative flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-left text-[0.78125rem] transition-colors duration-200 [@media(pointer:coarse)]:h-11 @min-[24.375rem]:rounded-[var(--radius-control)] @min-[24.375rem]:px-2.5 ${FOCUS} ${
                        i === presetIndex
                          ? "font-medium text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="mx-auto" style={{ width: "calc(var(--cell) * 7)" }}>
                <div className="flex h-9 items-center justify-between [@media(pointer:coarse)]:h-11">
                  <button
                    type="button"
                    aria-label="Previous month"
                    disabled={prevOff}
                    onClick={() => step(-1)}
                    className={`cursor-pointer disabled:cursor-default -ml-1 flex size-8 items-center justify-center rounded-full text-foreground transition-opacity hover:bg-secondary disabled:pointer-events-none disabled:opacity-30 [@media(pointer:coarse)]:size-11 ${FOCUS}`}
                  >
                    <Icon name="chevronLeft" size={16} className="size-4" />
                  </button>
                  <p className="text-[0.8125rem] font-medium text-foreground" aria-live="polite">
                    <TextMorph>{monthTitle}</TextMorph>
                  </p>
                  <button
                    type="button"
                    aria-label="Next month"
                    disabled={nextOff}
                    onClick={() => step(1)}
                    className={`cursor-pointer disabled:cursor-default -mr-1 flex size-8 items-center justify-center rounded-full text-foreground transition-opacity hover:bg-secondary disabled:pointer-events-none disabled:opacity-30 [@media(pointer:coarse)]:size-11 ${FOCUS}`}
                  >
                    <Icon name="chevronRight" size={16} className="size-4" />
                  </button>
                </div>

                <div className="flex text-xs text-muted-foreground" aria-hidden="true">
                  {weekdays.map((w, i) => (
                    <span
                      key={i}
                      className="flex h-7 items-center justify-center"
                      style={{ width: "var(--cell)" }}
                    >
                      {w}
                    </span>
                  ))}
                </div>

                <div
                  ref={gridRef}
                  role="grid"
                  aria-label={monthTitle}
                  onKeyDown={onGridKey}
                  onPointerLeave={() => setHover(null)}
                  className="relative"
                >
                  {/* The band and its dots, laid out per month so they never glide across a month change. */}
                  <div
                    key={monthKey}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                  >
                    {weeks.map((row, r) => {
                      let a = -1;
                      let b = -1;
                      if (band)
                        row.forEach((d, c) => {
                          if (d >= band.start && d <= band.end) {
                            if (a === -1) a = c;
                            b = c;
                          }
                        });
                      const on = a !== -1 && band !== null;
                      const opens = on && same(row[a], band.start);
                      const closes = on && same(row[b], band.end);
                      const after = band !== null && row[0] > band.end;
                      return (
                        <span
                          key={r}
                          className={`absolute ${anchor ? "bg-primary/[0.07]" : "bg-primary/[0.1]"}`}
                          style={{
                            top: `calc(var(--cell) * ${r} + ${INSET})`,
                            height: "var(--dot)",
                            left: on
                              ? `calc(var(--cell) * ${a} + ${opens ? INSET : "0.125rem"})`
                              : after
                                ? "0.125rem"
                                : "calc(var(--cell) * 7 - 2px)",
                            width: on
                              ? `calc(var(--cell) * ${b - a + 1} - ${opens ? INSET : "0.125rem"} - ${closes ? INSET : "0.125rem"})`
                              : "0",
                            opacity: on ? 1 : 0,
                            borderRadius: `${opens ? 62.4375 : 0.5}rem ${closes ? 62.4375 : 0.5}rem ${closes ? 62.4375 : 0.5}rem ${opens ? 62.4375 : 0.5}rem`,
                            transition: reduced
                              ? "none"
                              : `left ${GLIDE}ms ${EASE}, width ${GLIDE}ms ${EASE}, opacity 220ms ${EASE}, border-radius 260ms ${EASE}, background-color 200ms`,
                          }}
                        />
                      );
                    })}
                    {startAt && (
                      <Dot row={startAt.r} col={startAt.c} reduced={reduced} light={false} />
                    )}
                    {endAt && (
                      <Dot
                        row={endAt.r}
                        col={endAt.c}
                        reduced={reduced}
                        light={Boolean(anchor && hover)}
                      />
                    )}
                  </div>

                  {weeks.map((row, r) => (
                    <div key={r} role="row" className="relative flex">
                      {row.map((d) => {
                        const inMonth = d.getMonth() === month.getMonth();
                        const edge = band !== null && (same(d, band.start) || same(d, band.end));
                        const off = blocked(d);
                        return (
                          <button
                            key={d.toDateString()}
                            ref={(el) => {
                              if (el) dayRefs.current.set(d.toDateString(), el);
                              else dayRefs.current.delete(d.toDateString());
                            }}
                            type="button"
                            role="gridcell"
                            tabIndex={same(d, tabDay) ? 0 : -1}
                            aria-selected={band !== null && d >= band.start && d <= band.end}
                            aria-disabled={off || undefined}
                            aria-current={same(d, today) ? "date" : undefined}
                            aria-label={longFmt.format(d)}
                            onClick={() => {
                              setFocusDay(d);
                              pick(d);
                            }}
                            onPointerEnter={() => {
                              if (anchor && !off) setHover(d);
                            }}
                            className={`group flex items-center justify-center outline-none ${off ? "cursor-default" : ""}`}
                            style={{ width: "var(--cell)", height: "var(--cell)" }}
                          >
                            <span
                              className={`flex items-center justify-center rounded-full text-[0.8125rem] tabular-nums group-focus-visible:ring-2 group-focus-visible:ring-ring/40 @min-[24.375rem]:text-[0.78125rem] ${
                                edge
                                  ? "font-medium text-primary-foreground"
                                  : off
                                    ? "text-muted-foreground/35"
                                    : `${inMonth ? "text-foreground" : "text-muted-foreground"} group-hover:bg-secondary`
                              } ${same(d, today) && !edge ? "shadow-[inset_0_0_0_1px_var(--border)]" : ""}`}
                              style={{
                                width: "var(--dot)",
                                height: "var(--dot)",
                                transition: reduced
                                  ? "none"
                                  : `color 220ms ${EASE} ${edge ? 90 : 0}ms, background-color 160ms`,
                              }}
                            >
                              {d.getDate()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {footer}

            {/* The range as it stands, morphing while you pick, and the way out. */}
            <div
              className={`flex items-center justify-between gap-3 border-t border-border bg-popover py-2 pl-3.5 pr-2 ${portal ? "sticky bottom-0" : ""}`}
            >
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[0.78125rem] font-medium tabular-nums text-foreground">
                  <TextMorph>{band ? label(band) : placeholder}</TextMorph>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground" aria-hidden="true">
                  <NumberRoll value={count} />{" "}
                  <TextMorph>
                    {nights ? (count === 1 ? "night" : "nights") : count === 1 ? "day" : "days"}
                  </TextMorph>
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {onClear && committed ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClear();
                      request(false);
                    }}
                    className={`cursor-pointer h-8 rounded-full px-3 text-[0.78125rem] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground pointer-coarse:h-11 ${FOCUS}`}
                  >
                    Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => request(false)}
                  className={`cursor-pointer h-8 rounded-full px-3 text-[0.78125rem] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground pointer-coarse:h-11 ${FOCUS}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={apply}
                  disabled={!ready}
                  className={`cursor-pointer disabled:cursor-default h-8 rounded-full bg-primary px-3.5 text-[0.78125rem] font-medium text-primary-foreground transition-opacity disabled:opacity-40 pointer-coarse:h-11 ${FOCUS}`}
                >
                  Apply
                </button>
              </div>
            </div>
            <p className="sr-only" role="status">
              {announce}
            </p>
          </div>
        </PickerPortal>
      )}
    </div>
  );
}
