"use client";

import { useReducedMotion } from "motion/react";
import { bandColor } from "@/lib/band-color";

/**
 * The task-progress ring: one small circle whose arc is a completion fraction
 * and whose color defaults to the continuous band scale (red → rust → orange
 * → green+gold → green). `color` overrides the arc for gauges that carry
 * different semantics (plan completion stays primary-accent, not alarming
 * red-to-green). Null progress renders nothing at all — a day without tasks
 * carries no mark. Hitting 100% plays a one-shot pop (frozen under reduced
 * motion).
 */
export function ProgressRing({
  progress,
  size = 14,
  label,
  color,
}: {
  /** 0–1 fraction; null renders nothing. */
  progress: number | null;
  size?: number;
  /** Accessible description; omit when the parent labels the control. */
  label?: string;
  /** Explicit arc color; defaults to the band scale for the fraction. */
  color?: string;
}) {
  const reduce = useReducedMotion();
  if (progress === null) return null;
  const arc = color ?? bandColor(progress);
  const stroke = Math.max(1.5, size / 7);
  const r = (size - stroke - 1) / 2;
  const c = 2 * Math.PI * r;
  const full = progress >= 1;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={full && !reduce ? "hb-ring-pop" : undefined}
    >
      {full && !reduce ? (
        <style href="hb-ring-pop" precedence="default">
          {`@keyframes hb-ring-pop{0%{transform:scale(.55)}55%{transform:scale(1.3)}100%{transform:scale(1)}}.hb-ring-pop{animation:hb-ring-pop .5s cubic-bezier(.34,1.4,.64,1);transform-origin:center;transform-box:fill-box}`}
        </style>
      ) : null}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border)"
        strokeWidth={stroke}
      />
      {/* A zero-length round cap still paints a dot, which reads as a stray
          mark at the top of an empty ring — so an empty arc draws nothing. */}
      {progress > 0 ? (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={arc}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(c * progress).toFixed(2)} ${c.toFixed(2)}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={
            reduce
              ? undefined
              : {
                  transition:
                    "stroke-dasharray .4s cubic-bezier(.22,1,.36,1), stroke .3s ease",
                }
          }
        />
      ) : null}
    </svg>
  );
}
