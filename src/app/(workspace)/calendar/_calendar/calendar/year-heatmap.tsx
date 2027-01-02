"use client";

import * as React from "react";
import { NO_SCROLLBAR } from "@/platform/ui-scroll";
import { heatmapValues, type CalendarIndex } from "@/features/study-plan/calendar-entries";

/**
 * The year-progress strip — the heatmap-calendar geometry (one column per
 * week, seven rows of days, month and weekday labels, a hover tooltip and a
 * Less→More legend) rebuilt from house tokens. The registry original answers
 * hover and keyboard only; the adaptation adds **selection**: click, Enter or
 * Space on a cell opens that day in the day panel, so the year strip is a
 * real navigation surface, not just a chart.
 *
 * `values` come from `heatmapValues(index)`: completed work units plus logged
 * mocks per IST date. Intensity stays relative to the busiest day of the
 * window, and the empty cell is the muted token — a day with nothing
 * completed reads quiet, never red.
 *
 * The grid is wider than most phones, so it scrolls horizontally on its own
 * element (`NO_SCROLLBAR` hides the painted bar without disabling scroll);
 * desktop widths never scroll.
 */

const DAY = 86400000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Empty → busy: the primary-ink ramp over the muted token. */
const RAMP = [
  "var(--muted)",
  "color-mix(in oklab, var(--primary) 22%, var(--muted))",
  "color-mix(in oklab, var(--primary) 45%, var(--muted))",
  "color-mix(in oklab, var(--primary) 72%, var(--muted))",
  "var(--primary)",
];

const css = `
.cal-hm { position: relative; display: block; min-width: 0; box-sizing: border-box; font-family: inherit; }
.cal-hm *, .cal-hm *::before, .cal-hm *::after { box-sizing: border-box; }
.cal-hm-svg { display: block; max-width: 100%; overflow: visible; outline: none; }
.cal-hm-lab { fill: var(--muted-foreground); font-family: inherit; }
.cal-hm-col { animation: cal-hm-in .5s cubic-bezier(.22, .8, .24, 1) backwards; animation-delay: calc(var(--cal-hm-c, 0) * 14ms); }
.cal-hm-cell { outline: none; stroke: transparent; stroke-width: 1; transition: stroke .12s ease; }
.cal-hm[data-interactive="true"] .cal-hm-cell { cursor: pointer; }
.cal-hm-cell[data-on="true"] { stroke: var(--foreground); }
.cal-hm-cell:focus-visible { stroke: var(--primary); stroke-width: 1.5; }
.cal-hm-tip {
  position: absolute;
  z-index: 2;
  padding: 6px 9px;
  border-radius: var(--radius-control);
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--card-foreground);
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, .35);
  line-height: 1.4;
  white-space: nowrap;
  pointer-events: none;
  transform: translate(-50%, calc(-100% - 8px));
}
.cal-hm-tip-v { font-weight: 600; font-variant-numeric: tabular-nums; }
.cal-hm-tip-d { color: var(--muted-foreground); }
.cal-hm-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 8px; color: var(--muted-foreground); }
.cal-hm-total { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cal-hm-total b { color: var(--foreground); font-weight: 600; }
.cal-hm-legend { display: flex; align-items: center; gap: 4px; margin-left: auto; flex: none; }
.cal-hm-sw { width: 10px; height: 10px; border-radius: var(--radius-xs); }
.cal-hm[data-animate="false"] .cal-hm-col { animation: none; }
@keyframes cal-hm-in { from { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) {
  .cal-hm-col { animation: none !important; }
  .cal-hm-cell { transition: none !important; }
}
`;

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function parseDate(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return Date.UTC(2026, 0, 1);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function iso(ms: number) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function group(n: number) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function useWidth(fallback: number) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(fallback);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export function YearHeatmap({
  index,
  today,
  weeks = 52,
  unit = "item",
  showTotal = true,
  showLegend = true,
  animate = true,
  onCellSelect,
  className = "",
  ...rest
}: {
  index: CalendarIndex;
  /** Today's IST date — the grid always ends here. */
  today: string;
  weeks?: number;
  unit?: string;
  showTotal?: boolean;
  showLegend?: boolean;
  animate?: boolean;
  /** Activate a cell: open that day in the day panel. (Not the DOM
   * `onSelect` — this is the heatmap's own selection contract.) */
  onCellSelect?: (iso: string) => void;
} & React.HTMLAttributes<HTMLDivElement>) {
  const [ref, width] = useWidth(720);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [active, setActive] = React.useState<number | null>(null);
  const [tab, setTab] = React.useState<number | null>(null);
  const interactive = Boolean(onCellSelect);

  const values = React.useMemo(() => heatmapValues(index), [index]);

  const cols = Math.max(1, Math.round(weeks));
  const endMs = parseDate(today);
  const endDow = new Date(endMs).getUTCDay();
  const startMs = endMs - endDow * DAY - (cols - 1) * 7 * DAY;
  const lastIdx = (cols - 1) * 7 + endDow;

  const cells = React.useMemo(() => {
    const out: { idx: number; ms: number; v: number }[] = [];
    for (let idx = 0; idx <= lastIdx; idx++) {
      const ms = startMs + idx * DAY;
      const raw = values[iso(ms)];
      out.push({ idx, ms, v: Number.isFinite(raw) && raw > 0 ? raw : 0 });
    }
    return out;
  }, [values, startMs, lastIdx]);

  const peak = Math.max(1, ...cells.map((c) => c.v));
  const total = cells.reduce((s, c) => s + c.v, 0);
  const level = (v: number) =>
    v <= 0 ? 0 : Math.min(RAMP.length - 1, Math.ceil((v / peak) * (RAMP.length - 1)));

  const labelW = 28;
  const monthH = 16;
  const pitch = Math.max(5, Math.min(16, (width - labelW) / cols));
  const gap = Math.min(3, pitch * 0.22);
  const cell = pitch - gap;
  const gridW = labelW + cols * pitch - gap;
  const gridH = monthH + 7 * pitch - gap;
  const showWeekdays = pitch >= 9;

  const months: { c: number; name: string }[] = [];
  let lastCol = -10;
  for (let c = 0; c < cols; c++) {
    const d = new Date(startMs + c * 7 * DAY);
    if (d.getUTCDate() <= 7 && c - lastCol >= 3) {
      months.push({ c, name: MONTHS[d.getUTCMonth()] });
      lastCol = c;
    }
  }

  const tabIdx = tab ?? lastIdx;
  const word = unit.endsWith("s") ? unit : `${unit}s`;

  const fmtDate = (ms: number) => {
    const d = new Date(ms);
    return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  };

  const move = (to: number) => {
    if (to < 0 || to > lastIdx) return;
    setTab(to);
    setActive(to);
    const el = svgRef.current?.querySelector<SVGRectElement>(`[data-i="${to}"]`);
    el?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const base = active ?? tabIdx;
    const next: Record<string, number> = {
      ArrowLeft: base - 7,
      ArrowRight: base + 7,
      ArrowUp: base - 1,
      ArrowDown: base + 1,
      Home: 0,
      End: lastIdx,
    };
    if (e.key in next) {
      e.preventDefault();
      move(next[e.key]);
    } else if (e.key === "Enter" || e.key === " ") {
      const act = active ?? tabIdx;
      if (act != null) {
        e.preventDefault();
        onCellSelect?.(iso(cells[act]!.ms));
      }
    } else if (e.key === "Escape") {
      setActive(null);
    }
  };

  const act = active === null ? null : cells[active];
  let tip: React.ReactNode = null;
  if (act) {
    const col = Math.floor(act.idx / 7);
    const row = act.idx % 7;
    const left = labelW + col * pitch + cell / 2;
    const top = monthH + row * pitch;
    tip = (
      <div
        className="cal-hm-tip text-xs"
        aria-hidden="true"
        style={{ left: Math.min(Math.max(left, 74), Math.max(74, gridW - 74)), top }}
      >
        <div className="cal-hm-tip-v">
          {group(act.v)} {act.v === 1 ? unit : word}
        </div>
        <div className="cal-hm-tip-d">{fmtDate(act.ms)}</div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={`cal-hm ${className}`}
      data-animate={animate ? "true" : "false"}
      data-interactive={interactive ? "true" : "false"}
      {...rest}
    >
      <style href="cal-heatmap" precedence="default">
        {css}
      </style>
      {/* The year is wider than a phone; the strip scrolls on its own element. */}
      <div className={`overflow-x-auto ${NO_SCROLLBAR}`}>
        <div
          style={{ position: "relative", width: gridW, maxWidth: "none" }}
          onMouseLeave={() => setActive(null)}
        >
          <svg
            ref={svgRef}
            className="cal-hm-svg"
            width={gridW}
            height={gridH}
            viewBox={`0 0 ${gridW.toFixed(2)} ${gridH.toFixed(2)}`}
            role={interactive ? "group" : "img"}
            aria-label={`Year of activity ending ${fmtDate(endMs)}: ${group(total)} ${word} in total, busiest day ${group(peak)}.${
              interactive ? " Use the arrow keys to move between days." : ""
            }`}
            onKeyDown={interactive ? onKeyDown : undefined}
          >
            {months.map((m) => (
              <text
                key={m.c}
                className="cal-hm-lab text-xs"
                x={(labelW + m.c * pitch).toFixed(2)}
                y={10}
              >
                {m.name}
              </text>
            ))}
            {showWeekdays
              ? [1, 3, 5].map((r) => (
                  <text
                    key={r}
                    className="cal-hm-lab text-xs"
                    x={0}
                    y={(monthH + r * pitch + cell / 2).toFixed(2)}
                    dominantBaseline="middle"
                  >
                    {WEEKDAYS[r]}
                  </text>
                ))
              : null}
            {Array.from({ length: cols }, (_, c) => (
              <g key={c} className="cal-hm-col" style={{ ["--cal-hm-c" as string]: c }}>
                {cells.slice(c * 7, c * 7 + 7).map((d) => {
                  const dateIso = iso(d.ms);
                  const future = dateIso > today;
                  return (
                    <rect
                      key={d.idx}
                      className="cal-hm-cell"
                      data-i={d.idx}
                      data-on={active === d.idx ? "true" : "false"}
                      x={(labelW + c * pitch).toFixed(2)}
                      y={(monthH + (d.idx % 7) * pitch).toFixed(2)}
                      width={cell.toFixed(2)}
                      height={cell.toFixed(2)}
                      rx={Math.min(2.5, cell / 4).toFixed(2)}
                      fill={future ? "transparent" : RAMP[level(d.v)]}
                      role={interactive ? "button" : undefined}
                      tabIndex={interactive ? (d.idx === tabIdx ? 0 : -1) : undefined}
                      aria-label={
                        interactive
                          ? future
                            ? `No data yet for ${fmtDate(d.ms)}`
                            : `${group(d.v)} ${d.v === 1 ? unit : word} on ${fmtDate(d.ms)}. Activate to open the day.`
                          : undefined
                      }
                      aria-disabled={interactive && future ? true : undefined}
                      onMouseEnter={interactive ? () => setActive(d.idx) : undefined}
                      onFocus={
                        interactive
                          ? () => {
                              setActive(d.idx);
                              setTab(d.idx);
                            }
                          : undefined
                      }
                      onBlur={interactive ? () => setActive(null) : undefined}
                      onClick={() => interactive && !future && onCellSelect?.(dateIso)}
                    />
                  );
                })}
              </g>
            ))}
          </svg>
          {tip}
        </div>
      </div>
      {showTotal || showLegend ? (
        <div className="cal-hm-foot text-xs">
          {showTotal ? (
            <span className="cal-hm-total">
              <b>{group(total)}</b> {word} in {cols} weeks
            </span>
          ) : null}
          {showLegend ? (
            <span className="cal-hm-legend" aria-hidden="true">
              <span>Less</span>
              {RAMP.map((c, i) => (
                <span key={i} className="cal-hm-sw" style={{ background: c }} />
              ))}
              <span>More</span>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
