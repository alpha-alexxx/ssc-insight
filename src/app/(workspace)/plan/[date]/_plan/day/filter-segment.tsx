"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Work-list filter — adapted from the Hyperblur `micro-rubber-segment`
 * registry component (kept unimported at
 * `src/components/hyperblur/micro-rubber-segment.tsx`).
 *
 * Kept: the selection pill's two edges travel on different springs, so it
 * leads with one edge and lets the other catch up — the gesture that makes a
 * three-way filter feel like one object rather than three buttons. Also kept:
 * the radiogroup semantics with arrow / Home / End keys and roving tabIndex.
 *
 * Dropped on purpose: the original's `idle` ghost, which cycles the selection
 * on its own every 1.8s. On a work surface an unattended control that changes
 * its own state is a bug, not a delight — `idle` is not exposed here at all.
 * The hardcoded `#111111` / `#8f8f8f` / `#fff` palette is replaced by
 * `--muted`, `--foreground` and `--primary`.
 */

export type FilterOption<T extends string> = {
  value: T;
  label: string;
  /** Optional count shown after the label, e.g. "Outstanding 3". */
  count?: number;
};

export function FilterSegment<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const pillRef = React.useRef<HTMLSpanElement>(null);
  const btnRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const valueIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const geometry = React.useRef({
    L: -1,
    R: 0,
    vL: 0,
    vR: 0,
    dir: 1,
    prev: -1,
    raf: 0,
    last: 0,
    reduced: false,
  });

  React.useEffect(() => {
    const root = rootRef.current;
    const pill = pillRef.current;
    if (!root || !pill) return;
    const s = geometry.current;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    s.reduced = mq.matches;

    const target = () => {
      const button = btnRefs.current[valueIndex];
      if (!button) return null;
      return { l: button.offsetLeft, r: button.offsetLeft + button.offsetWidth };
    };

    const draw = () => {
      pill.style.width = `${Math.max(4, s.R - s.L).toFixed(2)}px`;
      pill.style.transform = `translate3d(${s.L.toFixed(2)}px,0,0)`;
    };

    const jump = () => {
      const to = target();
      if (!to) return;
      s.L = to.l;
      s.R = to.r;
      s.vL = 0;
      s.vR = 0;
      draw();
    };

    const tick = (now: number) => {
      s.raf = 0;
      const to = target();
      if (!to) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - s.last) / 1000));
      s.last = now;
      if (s.L < 0) {
        s.L = to.l;
        s.R = to.r;
      }
      // The edge leading the travel is the stiff spring; the trailing edge is
      // soft, which is what produces the stretch instead of a flat slide.
      const lead = { k: 520, c: 30 };
      const trail = { k: 170, c: 17 };
      const left = s.dir > 0 ? trail : lead;
      const right = s.dir > 0 ? lead : trail;
      let remaining = dt;
      while (remaining > 0) {
        const step = Math.min(remaining, 1 / 120);
        s.vL += (left.k * (to.l - s.L) - left.c * s.vL) * step;
        s.L += s.vL * step;
        s.vR += (right.k * (to.r - s.R) - right.c * s.vR) * step;
        s.R += s.vR * step;
        remaining -= step;
      }
      draw();
      const settled =
        Math.abs(to.l - s.L) < 0.05 &&
        Math.abs(to.r - s.R) < 0.05 &&
        Math.abs(s.vL) < 0.05 &&
        Math.abs(s.vR) < 0.05;
      if (settled) {
        s.L = to.l;
        s.R = to.r;
        s.vL = 0;
        s.vR = 0;
        draw();
        return;
      }
      s.raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (s.reduced) {
        jump();
        return;
      }
      if (!s.raf) {
        s.last = performance.now();
        s.raf = requestAnimationFrame(tick);
      }
    };

    if (s.prev !== valueIndex) {
      s.dir = s.prev < 0 ? 1 : valueIndex >= s.prev ? 1 : -1;
      s.prev = valueIndex;
      if (s.L < 0) jump();
      wake();
    }

    const observer = new ResizeObserver(() => {
      s.L = -1;
      jump();
    });
    observer.observe(root);
    const onMq = () => {
      s.reduced = mq.matches;
      if (mq.matches) {
        cancelAnimationFrame(s.raf);
        s.raf = 0;
        jump();
      }
    };
    mq.addEventListener("change", onMq);

    return () => {
      cancelAnimationFrame(s.raf);
      observer.disconnect();
      mq.removeEventListener("change", onMq);
    };
  }, [valueIndex, options.length]);

  function step(from: number, delta: number) {
    const count = options.length;
    for (let k = 1; k <= count; k += 1) {
      const index = (from + delta * k + count * k) % count;
      if (options[index]) return index;
    }
    return from;
  }

  return (
    <div
      ref={rootRef}
      role="radiogroup"
      aria-label={label}
      className={cn(
        "relative inline-flex shrink-0 items-center gap-0.5 rounded-full bg-muted p-1",
        className,
      )}
      onKeyDown={(event) => {
        let next = -1;
        if (event.key === "ArrowRight" || event.key === "ArrowDown")
          next = step(valueIndex, 1);
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
          next = step(valueIndex, -1);
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = options.length - 1;
        else return;
        event.preventDefault();
        const option = options[next];
        if (!option) return;
        onChange(option.value);
        btnRefs.current[next]?.focus();
      }}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-card shadow-[inset_0_0_0_1px_var(--border)]"
      />
      {options.map((option, index) => {
        const active = index === valueIndex;
        return (
          <button
            key={option.value}
            ref={(el) => {
              btnRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative z-1 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors sm:min-h-7",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {typeof option.count === "number" && (
              <span
                className={cn(
                  "tabular-nums",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default FilterSegment;
