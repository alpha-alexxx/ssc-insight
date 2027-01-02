"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { drawPath } from "@/platform/motion";
import { shortDate, istDateKey } from "@/platform/format";
import { formatNumber as n } from "@/features/attempts/domain";
import type { Analytics, PerformancePoint } from "@/platform/analytics";
import { attemptDayBucket } from "@/platform/performance-metrics";
import { TrendChart } from "@/components/ui/trend-chart";
import { Panel, subjectColor } from "./panel";
import { useSize, smoothPath, niceDomain } from "./use-size";

/**
 * The evidence chart: the trend the findings claim, drawn out.
 *
 * One chart per scope grain. `full`/`sectional`/all render Hairline's
 * `TrendChart` over the scope's points — one value per saved result, read by
 * pointer or keys, with the target drawn in as the dashed comparison line
 * and the readout's note line carrying the result's own context (name,
 * platform, marks, accuracy, percentile).
 *
 * `subject` renders one hand-rolled line per subject series, time-scaled
 * across the union of dates, each in its fixed subject chart hue. A
 * multi-series sparse time chart is not in the Hairline chart set, so this
 * one is composed from the tokens directly (same treatment as the radar).
 */

const HEIGHT = 320;
const PAD = { l: 40, r: 18, t: 18, b: 30 };

const pct = (value: number | null | undefined, digits = 1) =>
  value == null ? "—" : `${n(value, digits)}%`;

export function TrendPanel({ analytics }: { analytics: Analytics }) {
  const target =
    analytics.target.comparable && analytics.target.percentage != null
      ? analytics.target.percentage
      : null;
  const points = analytics.trend.points;

  return (
    <Panel
      icon="trend"
      title="The evidence"
      description={
        analytics.scope === "subject"
          ? "One line per subject series, by attempt date."
          : "Score percentage per result, oldest to newest."
      }
    >
      {analytics.scope === "subject" ? (
        <SubjectLinesChart points={points} />
      ) : (
        <AreaTrendChart
          points={points}
          target={target}
          caption={
            analytics.scope === "full"
              ? "one point per saved full mock"
              : "one point per result in view"
          }
        />
      )}
    </Panel>
  );
}

/* ------------------------------------------------------- single-scope area */

function AreaTrendChart({
  points,
  target,
  caption,
}: {
  points: PerformancePoint[];
  target: number | null;
  caption: string;
}) {
  if (points.length === 0) return null;

  // One bucket per attempt's IST day. `p.date` is a full ISO timestamp, so the
  // day must be read through attemptDayBucket — appending another time suffix
  // used to yield NaN and crash the whole route. A result whose date cannot be
  // read is dropped: an absent point is honest, a point at epoch is not.
  // Two results on one day share a bucket; the note line and the sr-only table
  // still carry both.
  const rows = points
    .map((point) => ({ point, bucket: attemptDayBucket(point.date) }))
    .filter((row) => Number.isFinite(row.bucket));
  if (rows.length === 0) return null;

  const buckets = rows.map((row) => row.bucket);
  const values = rows.map((row) => row.point.percentage);

  const note = (index: number): string => {
    const point = rows[index]!.point;
    return [
      point.name,
      point.platform,
      `${n(point.score)}/${n(point.maxScore)}`,
      point.accuracy == null ? "no accuracy" : `${n(point.accuracy)}% accuracy`,
      point.percentile != null ? `${n(point.percentile)} %ile` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  const latest = rows[rows.length - 1]?.point ?? null;

  return (
    <div>
      {/* One series, one scale: the label names the measure and the right side
          carries the two reference readings a reader looks for — where the
          last result landed and the target the dashed line draws. */}
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-muted-foreground">Score percentage</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          Latest{" "}
          <span className="font-medium text-foreground">
            {latest ? pct(latest.percentage) : "—"}
          </span>
          {target != null && (
            <>
              <span aria-hidden="true"> · </span>
              Target <span className="font-medium text-foreground">{n(target, 1)}%</span>
            </>
          )}
        </p>
      </div>
      <TrendChart
        buckets={buckets}
        values={values}
        interval="day"
        kind="percent"
        label={`Score percentage across ${rows.length} results${target != null ? ", with the target line" : ""}`}
        previous={target != null ? values.map(() => target) : undefined}
        previousLabel="target"
        note={note}
      />
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Percentages across {caption}
        {rows.length < points.length
          ? ` · ${points.length - rows.length} with an unreadable date left out`
          : ""}
        .
      </p>
    </div>
  );
}

/* ------------------------------------------------------ subject multi-line */

type SubjectSeries = {
  id: string;
  label: string;
  points: PerformancePoint[];
};

function seriesOf(points: PerformancePoint[]): SubjectSeries[] {
  const byId = new Map<string, SubjectSeries>();
  for (const point of points) {
    const series = byId.get(point.seriesId) ?? {
      id: point.seriesId,
      label: point.seriesLabel,
      points: [],
    };
    series.points.push(point);
    byId.set(point.seriesId, series);
  }
  for (const series of byId.values())
    series.points.sort((a, b) => istDateKey(a.date).localeCompare(istDateKey(b.date)));
  return [...byId.values()].sort((a, b) => b.points.length - a.points.length);
}

function SubjectLinesChart({ points }: { points: PerformancePoint[] }) {
  const reduced = useReducedMotion();
  const [ref, width] = useSize<HTMLDivElement>();
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  // Every point is keyed by its IST day, read from the full timestamp it
  // carries — never re-suffixed. A point with an unreadable date is dropped
  // rather than plotted at NaN, which used to collapse the whole line.
  const usable = useMemo(() => points.filter((point) => istDateKey(point.date) !== ""), [points]);
  const series = useMemo(() => seriesOf(usable), [usable]);

  const dates = useMemo(
    () => [...new Set(usable.map((p) => istDateKey(p.date)))].sort((a, b) => a.localeCompare(b)),
    [usable],
  );
  const values = usable.map((p) => p.percentage);
  const [min, max] = useMemo(() => niceDomain(values, null), [values]);

  const svgWidth = Math.max(100, width); // viewBox baseline
  const innerW = Math.max(0, svgWidth - PAD.l - PAD.r);
  const innerH = HEIGHT - PAD.t - PAD.b;
  const toViewBox = width > 0 ? svgWidth / width : 1;
  const toCssPx = svgWidth > 0 ? width / svgWidth : 1;
  // A day key ("2026-10-09") parses as UTC midnight, so the axis is a pure
  // day scale with no hour drift.
  const timeOf = (dayKey: string) => Date.parse(`${dayKey}T00:00:00Z`);
  const tMin = dates.length ? timeOf(dates[0]!) : 0;
  const tMax = dates.length ? timeOf(dates[dates.length - 1]!) : 1;
  const xAt = (dayKey: string) =>
    dates.length > 1
      ? PAD.l + ((timeOf(dayKey) - tMin) / Math.max(1, tMax - tMin)) * innerW
      : PAD.l + innerW / 2;
  const yAt = (v: number) => PAD.t + innerH * (1 - (v - min) / Math.max(1, max - min));

  if (usable.length === 0) return null;

  const colorOf = (series: SubjectSeries) => subjectColor(series.id);

  const onChartKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!dates.length) return;
    if (event.key === "Escape") {
      setHoverDate(null);
      setKeyboard(false);
      return;
    }
    const currentIdx = hoverDate ? dates.indexOf(hoverDate) : dates.length - 1;
    const at = currentIdx >= 0 ? currentIdx : dates.length - 1;
    const moves: Record<string, number> = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      Home: 0,
      End: dates.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setKeyboard(true);
    const nextIdx = Math.min(
      dates.length - 1,
      Math.max(0, hoverDate === null ? at : moves[event.key]!),
    );
    setHoverDate(dates[nextIdx]!);
  };

  const hoverPoints = hoverDate
    ? series
        .map((s) => ({
          series: s,
          point: s.points.find((p) => istDateKey(p.date) === hoverDate),
        }))
        .filter((row): row is { series: SubjectSeries; point: PerformancePoint } =>
          Boolean(row.point),
        )
    : [];

  return (
    <div>
      {/* legend — also the touch fallback for the hover tooltip */}
      <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 min-w-0">
        {series.map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground truncate"
          >
            <span
              aria-hidden
              className="inline-block size-2 rounded-[var(--radius-xs)] shrink-0"
              style={{ background: colorOf(s) }}
            />
            <span className="truncate">{s.label}</span>
          </span>
        ))}
      </div>
      <div
        ref={ref}
        role="group"
        tabIndex={0}
        aria-label={`Score percentage per subject across ${dates.length} attempt dates. Use left and right arrow keys to inspect each date.`}
        onKeyDown={onChartKeyDown}
        onBlur={() => {
          if (keyboard) {
            setHoverDate(null);
            setKeyboard(false);
          }
        }}
        className="relative min-w-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {width >= 40 && (
          <svg
            viewBox={`0 0 ${svgWidth} ${HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-auto max-w-full"
            aria-hidden="true"
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const x = event.clientX - rect.left;
              const viewBoxX = x * toViewBox;
              const inner = Math.min(Math.max(viewBoxX - PAD.l, 0), innerW);
              const ratio = innerW ? inner / innerW : 0;
              const target = tMin + ratio * (tMax - tMin);
              let nearest = dates[0]!;
              let bestGap = Infinity;
              for (const date of dates) {
                const gap = Math.abs(timeOf(date) - target);
                if (gap < bestGap) {
                  bestGap = gap;
                  nearest = date;
                }
              }
              setKeyboard(false);
              setHoverDate(nearest);
            }}
            onPointerDown={(event) => {
              if (event.pointerType === "mouse") return;
              const rect = event.currentTarget.getBoundingClientRect();
              const x = event.clientX - rect.left;
              const viewBoxX = x * toViewBox;
              const inner = Math.min(Math.max(viewBoxX - PAD.l, 0), innerW);
              const ratio = innerW ? inner / innerW : 0;
              const target = tMin + ratio * (tMax - tMin);
              let nearest = dates[0]!;
              let bestGap = Infinity;
              for (const date of dates) {
                const gap = Math.abs(timeOf(date) - target);
                if (gap < bestGap) {
                  bestGap = gap;
                  nearest = date;
                }
              }
              setKeyboard(false);
              setHoverDate(nearest);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setHoverDate(null);
            }}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const value = min + (max - min) * t;
              const y = yAt(value);
              return (
                <g key={t}>
                  <line
                    x1={PAD.l}
                    x2={width - PAD.r}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeWidth={t === 0 || t === 1 ? 1 : 0.5}
                    strokeOpacity={t === 0 || t === 1 ? 1 : 0.6}
                  />
                  <text
                    x={PAD.l - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="tabular-nums fill-muted-foreground text-xs"
                  >
                    {Math.round(value)}%
                  </text>
                </g>
              );
            })}

            {dates.length > 1 ? (
              <text x={PAD.l} y={HEIGHT - 8} className="tabular-nums fill-muted-foreground text-xs">
                {shortDate(dates[0]!)}
              </text>
            ) : null}
            {dates.length > 1 ? (
              <text
                x={svgWidth - PAD.r}
                y={HEIGHT - 8}
                textAnchor="end"
                className="tabular-nums fill-muted-foreground text-xs"
              >
                {shortDate(dates[dates.length - 1]!)}
              </text>
            ) : null}

            {series.map((s, si) => {
              const stroke = colorOf(s);
              const path = smoothPath(
                s.points.map(
                  (p) => [xAt(istDateKey(p.date)), yAt(p.percentage)] as [number, number],
                ),
              );
              return (
                <g key={s.id}>
                  {s.points.length > 1 ? (
                    <motion.path
                      d={path}
                      fill="none"
                      stroke={stroke}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={reduced ? undefined : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={drawPath(1.15, 0.1 + si * 0.09)}
                    />
                  ) : (
                    <circle
                      cx={xAt(istDateKey(s.points[0]!.date))}
                      cy={yAt(s.points[0]!.percentage)}
                      r="3.5"
                      fill={stroke}
                    />
                  )}
                  {s.points.map((p) => (
                    <circle
                      key={p.key}
                      cx={xAt(istDateKey(p.date))}
                      cy={yAt(p.percentage)}
                      r={hoverDate === istDateKey(p.date) ? 4 : 2.5}
                      fill="var(--background)"
                      stroke={stroke}
                      strokeWidth="1.75"
                    />
                  ))}
                </g>
              );
            })}

            {hoverDate ? (
              <line
                x1={xAt(hoverDate)}
                x2={xAt(hoverDate)}
                y1={PAD.t}
                y2={PAD.t + innerH}
                stroke="var(--foreground)"
                strokeWidth="1"
                strokeOpacity={0.4}
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>
        )}

        {hoverDate && hoverPoints.length > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 z-10 min-w-44 max-w-60 rounded-xl bg-popover px-3 py-2 text-popover-foreground shadow-[0_0_0_1px_var(--border)]"
            style={{
              left: Math.min(Math.max(xAt(hoverDate) * toCssPx - 88, 4), Math.max(4, width - 192)),
            }}
          >
            <p className="tabular-nums text-xs text-muted-foreground">{shortDate(hoverDate)}</p>
            <ul className="mt-1 space-y-0.5">
              {hoverPoints.map(({ series: s, point }) => (
                <li
                  key={s.id}
                  className="flex items-center gap-1.5 text-xs text-foreground tabular-nums"
                >
                  <span
                    aria-hidden
                    className="inline-block size-2 rounded-[var(--radius-xs)]"
                    style={{ background: colorOf(s) }}
                  />
                  <span className="min-w-0 flex-1 truncate">{s.label}</span>
                  <span>{pct(point.percentage)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <p aria-live="polite" className="sr-only">
        {keyboard && hoverDate && hoverPoints.length > 0
          ? `${shortDate(hoverDate)}: ${hoverPoints.map(({ series: s, point }) => `${s.label} ${pct(point.percentage)}`).join(", ")}.`
          : ""}
      </p>
      <div className="sr-only">
        <table>
          <caption>Score percentage per subject by attempt date</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              {series.map((s) => (
                <th key={s.id} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dates.map((date) => (
              <tr key={date}>
                <th scope="row">{shortDate(date)}</th>
                {series.map((s) => {
                  const found = s.points.find((p) => istDateKey(p.date) === date);
                  return <td key={s.id}>{found ? pct(found.percentage) : "—"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
