"use client";

import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE } from "@/platform/motion";
import { formatNumber as n } from "@/features/attempts/domain";
import { shortDate } from "@/platform/format";
import type { Analytics } from "@/platform/analytics";
import type { DeepDiveSubject } from "@/platform/analytics";
import {
  areaPath as buildAreaPath,
  chartCoords,
  smoothPath as buildSmoothPath,
} from "@/components/ui/chart-geometry";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Panel, subjectColor, subjectColorClass } from "./panel";
import { useSize, smoothPath } from "./use-size";
import { cn } from "@/components/ui/class-names";

/**
 * Per-subject deep-dive: one expandable card per series in scope.
 *
 * Collapsed, each card carries the series' population, its score percentage,
 * an accuracy badge and a Hairline sparkline of its own tail — the sparkline
 * carries the subject's fixed chart hue, so a reader can tell subjects apart
 * before expanding. Expanded (one at a time — this is a ledger, not a
 * dashboard of dashboards) it draws the series' line with the same
 * smoothing and hover tooltip grammar as the evidence chart above; that
 * per-subject line is composed from the tokens (the Hairline set has no
 * sparse multi-date line chart). Series with no results stay disabled: one
 * cannot expand what has no numbers.
 */

const CHART_H = 172;
const PAD = { l: 34, r: 14, t: 14, b: 22 };

const accuracyTone = (accuracy: number | null): BadgeTone =>
  accuracy == null ? "neutral" : accuracy >= 80 ? "success" : accuracy >= 65 ? "warning" : "danger";

export function SubjectDeepDive({ analytics }: { analytics: Analytics }) {
  const subjects = analytics.deepDive ?? [];
  if (!subjects.length) return null;

  return (
    <Panel
      icon="layers"
      title="Subject deep-dive"
      description="One card per series in scope — expand for the line behind the number."
    >
      {/* A 6-track grid so cards can fill any row exactly: 1 col on phones,
          2 from sm, 3 from xl. `spanFor` widens the cards of a short last row
          (5 subjects → 2+2+2 over 3+3 at xl, 2+2 over a full-width card at sm)
          so no row ever ends in an empty cell. */}
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <DeepDiveCards subjects={subjects} />
      </div>
    </Panel>
  );
}

/** Column spans (in a 6-track xl grid / 2-track sm grid) that leave no gaps. */
function spanFor(index: number, count: number): string {
  const smSpan = count % 2 === 1 && index === count - 1 ? "sm:col-span-2" : "sm:col-span-1";
  const rem = count % 3;
  const lastRowStart = count - (rem === 0 ? 3 : rem);
  const inLastRow = index >= lastRowStart;
  const perRow = inLastRow ? (rem === 0 ? 3 : rem) : 3;
  const xlSpan = perRow === 3 ? "xl:col-span-2" : perRow === 2 ? "xl:col-span-3" : "xl:col-span-6";
  return `${smSpan} ${xlSpan}`;
}

/** Decorative, non-interactive preview sparkline safe inside a <button> (pure SVG phrasing content). */
function PreviewSparkline({
  values,
  colorClass,
}: {
  values: { date: string; value: number }[];
  colorClass: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `deep-dive-spark-${uid}`;
  const w = 240;
  const h = 44;
  const { linePath, areaPath, lastCoord } = useMemo(() => {
    const coords = chartCoords(values, w, h, 4);
    const valid = coords.filter((c): c is NonNullable<typeof c> => c != null);
    if (valid.length < 2) return { linePath: "", areaPath: "", lastCoord: null };
    return {
      linePath: buildSmoothPath(coords),
      areaPath: buildAreaPath(coords, h),
      lastCoord: valid[valid.length - 1] ?? null,
    };
  }, [values]);

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={cn("pointer-events-none block h-11 w-full overflow-visible", colorClass)}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      {linePath && (
        <path
          d={linePath}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {lastCoord && <circle cx={lastCoord.x} cy={lastCoord.y} r={2.5} fill="currentColor" />}
    </svg>
  );
}

function DeepDiveCards({ subjects }: { subjects: DeepDiveSubject[] }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      {subjects.map((subject, index) => {
        const expandable = subject.trend.length > 0;
        const isOpen = open === subject.id;
        const panelId = `deep-dive-${subject.id}`;
        const firstPoint = subject.trend[0];
        const lastPoint = subject.trend[subject.trend.length - 1];
        return (
          <article
            key={subject.id}
            className={cn(
              "min-w-0 rounded-xl bg-card",
              spanFor(index, subjects.length),
              isOpen ? "" : "shadow-[inset_0_0_0_1px_var(--border)]",
            )}
            style={
              isOpen ? { boxShadow: `inset 0 0 0 1.5px ${subjectColor(subject.id)}` } : undefined
            }
          >
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              disabled={!expandable}
              onClick={() => setOpen(isOpen ? null : subject.id)}
              className="flex w-full cursor-pointer items-start gap-3 rounded-xl px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
            >
              <span
                aria-hidden
                className="mt-1 inline-block size-2.5 shrink-0 rounded-[var(--radius-xs)]"
                style={{
                  background: subjectColor(subject.id),
                }}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {subject.name}
                  </span>
                  <span className="shrink-0 text-lg font-semibold leading-none tabular-nums text-foreground">
                    {subject.percentage == null ? "—" : `${n(subject.percentage)}%`}
                  </span>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                  <span>
                    {subject.count} result{subject.count === 1 ? "" : "s"} in view
                  </span>
                  <Badge tone={accuracyTone(subject.accuracy)} size="sm">
                    {subject.accuracy == null ? "no accuracy" : `${n(subject.accuracy)}% accuracy`}
                  </Badge>
                </span>
                <span className="mt-2 block h-11">
                  {subject.trend.length >= 2 ? (
                    <>
                      <PreviewSparkline
                        values={subject.trend.map((point) => ({
                          value: point.percentage,
                          date: shortDate(point.date),
                        }))}
                        colorClass={subjectColorClass(subject.id)}
                      />
                      {firstPoint && lastPoint ? (
                        <span className="sr-only">
                          {`${subject.name} score trend: ${subject.trend.length} results from ${n(firstPoint.percentage)}% to ${n(lastPoint.percentage)}%.`}
                        </span>
                      ) : null}
                    </>
                  ) : subject.trend.length === 1 ? (
                    <span className="block text-xs leading-[2.75rem] text-muted-foreground">
                      One result — a trend appears after the second.
                    </span>
                  ) : null}
                </span>
              </span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && expandable ? (
                <motion.div
                  key="details"
                  id={panelId}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE }}
                  className="overflow-hidden border-t border-border"
                >
                  <SubjectLineChart subject={subject} />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </article>
        );
      })}
    </>
  );
}

/** The expanded card's line chart — same grammar as the evidence chart, smaller. */
function SubjectLineChart({ subject }: { subject: DeepDiveSubject }) {
  const reduced = useReducedMotion();
  const [ref, width] = useSize<HTMLDivElement>();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const points = subject.trend;

  const values = points.map((point) => point.percentage);
  const min = Math.max(0, Math.floor((Math.min(...values) - 4) / 10) * 10);
  const max = Math.min(100, Math.ceil((Math.max(...values) + 4) / 10) * 10);
  const span = Math.max(20, max - min);

  const svgWidth = Math.max(100, width);
  const innerW = Math.max(0, svgWidth - PAD.l - PAD.r);
  const innerH = CHART_H - PAD.t - PAD.b;
  const toViewBox = width > 0 ? svgWidth / width : 1;
  const toCssPx = svgWidth > 0 ? width / svgWidth : 1;
  const xAt = (i: number) =>
    points.length > 1 ? PAD.l + (i / (points.length - 1)) * innerW : PAD.l + innerW / 2;
  const yAt = (v: number) => PAD.t + innerH * (1 - (v - min) / span);

  const stroke = subjectColor(subject.id);

  const indexForClientX = (clientX: number, rect: DOMRect) => {
    const x = clientX - rect.left;
    const viewBoxX = x * toViewBox;
    const inner = Math.min(Math.max(viewBoxX - PAD.l, 0), innerW);
    return points.length > 1 ? Math.round((inner / innerW) * (points.length - 1)) : 0;
  };

  const onChartKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!points.length) return;
    if (event.key === "Escape") {
      setHoverIndex(null);
      setKeyboard(false);
      return;
    }
    const at = hoverIndex ?? points.length - 1;
    const moves: Record<string, number> = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      Home: 0,
      End: points.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setKeyboard(true);
    setHoverIndex(
      Math.min(points.length - 1, Math.max(0, hoverIndex === null ? at : moves[event.key]!)),
    );
  };

  return (
    <div className="px-2 py-2 min-w-0">
      <div
        ref={ref}
        role="group"
        tabIndex={0}
        aria-label={`${subject.name} score percentage across ${points.length} results. Use left and right arrow keys to inspect each result.`}
        onKeyDown={onChartKeyDown}
        onBlur={() => {
          if (keyboard) {
            setHoverIndex(null);
            setKeyboard(false);
          }
        }}
        className="relative min-w-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {width >= 40 && points.length > 0 ? (
          <svg
            viewBox={`0 0 ${svgWidth} ${CHART_H}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-auto max-w-full"
            aria-hidden="true"
            onPointerMove={(event) => {
              setKeyboard(false);
              setHoverIndex(
                indexForClientX(event.clientX, event.currentTarget.getBoundingClientRect()),
              );
            }}
            onPointerDown={(event) => {
              if (event.pointerType === "mouse") return;
              setKeyboard(false);
              setHoverIndex(
                indexForClientX(event.clientX, event.currentTarget.getBoundingClientRect()),
              );
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") setHoverIndex(null);
            }}
          >
            {[0, 0.5, 1].map((t) => {
              const value = min + span * t;
              const y = yAt(value);
              return (
                <g key={t}>
                  <line
                    x1={PAD.l}
                    x2={svgWidth - PAD.r}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeWidth={t === 0 ? 1 : 0.5}
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={PAD.l - 6}
                    y={y + 3}
                    textAnchor="end"
                    className="tabular-nums fill-muted-foreground text-xs"
                  >
                    {Math.round(value)}%
                  </text>
                </g>
              );
            })}
            <motion.path
              d={smoothPath(
                points.map((point, i) => [xAt(i), yAt(point.percentage)] as [number, number]),
              )}
              fill="none"
              stroke={stroke}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              initial={reduced ? undefined : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, ease: EASE }}
            />
            {points.map((point, i) => (
              <circle
                key={point.key}
                cx={xAt(i)}
                cy={yAt(point.percentage)}
                r={hoverIndex === i ? 4 : 2.75}
                fill="var(--background)"
                stroke={stroke}
                strokeWidth="1.75"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <text x={PAD.l} y={CHART_H - 6} className="tabular-nums fill-muted-foreground text-xs">
              {shortDate(points[0]!.date)}
            </text>
            {points.length > 1 ? (
              <text
                x={svgWidth - PAD.r}
                y={CHART_H - 6}
                textAnchor="end"
                className="tabular-nums fill-muted-foreground text-xs"
              >
                {shortDate(points[points.length - 1]!.date)}
              </text>
            ) : null}
          </svg>
        ) : null}
        {hoverIndex != null && points[hoverIndex] && width >= 40 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 z-10 max-w-52 rounded-xl bg-popover px-2.5 py-1.5 text-popover-foreground shadow-[0_0_0_1px_var(--border)]"
            style={{
              left: Math.min(Math.max(xAt(hoverIndex) * toCssPx - 90, 4), Math.max(4, width - 196)),
            }}
          >
            <p className="truncate text-xs font-medium text-foreground">
              {points[hoverIndex].name}
            </p>
            <p className="tabular-nums text-xs text-muted-foreground">
              {shortDate(points[hoverIndex].date)} · {n(points[hoverIndex].percentage)}% ·{" "}
              {n(points[hoverIndex].score)}/{n(points[hoverIndex].maxScore)}
            </p>
          </div>
        ) : null}
      </div>

      <p aria-live="polite" className="sr-only">
        {keyboard && hoverIndex != null && points[hoverIndex]
          ? `${points[hoverIndex]!.name}, ${shortDate(points[hoverIndex]!.date)}: ${n(points[hoverIndex]!.percentage)}%, ${n(points[hoverIndex]!.score)} of ${n(points[hoverIndex]!.maxScore)}.`
          : ""}
      </p>
      <div className="sr-only">
        <table>
          <caption>{subject.name} score history</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Mock</th>
              <th scope="col">Score</th>
              <th scope="col">Percentage</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.key}>
                <th scope="row">{shortDate(point.date)}</th>
                <td>{point.name}</td>
                <td>
                  {n(point.score)}/{n(point.maxScore)}
                </td>
                <td>{n(point.percentage)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
