"use client";

import * as React from "react";
import { PlainIcon } from "@/components/ui/icon";
import { NumberRoll } from "@/components/ui/number-roll";
import { DUR_MS } from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * STEPPER INPUT: a tactile number control with acceleration
 *
 *   single tap   increments or decrements by step, rolling
 *                the odometer in the direction of travel
 *   holding      waits 300ms, then accelerates smoothly from
 *                100ms down to 30ms intervals with scaled steps
 *   boundary     hitting min or max bounds disables the action
 *                and gives the container an elastic bumper shake
 *   direct edit  the number is a real spinbutton: Tab or a press
 *                lands in it with the value selected, typing
 *                commits on blur or Enter, Escape puts it back
 * ───────────────────────────────────────────────────────── */

export interface StepperInputProps {
  /** Accessible label, e.g. "Team seats" or "Border radius". */
  label: string;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Large step for PageUp/PageDown and prolonged acceleration. Defaults to step * 10. */
  largeStep?: number;
  /** Optional unit appended to the number, e.g. "px", "%", "seats". */
  unit?: string;
  /** Format options passed to NumberRoll when not editing. */
  format?: Intl.NumberFormatOptions;
  /** "field" has the corners of every other form control; "pill" is fully round. */
  variant?: "pill" | "field";
  size?: "sm" | "default";
  disabled?: boolean;
  name?: string;
  /** The number field's id, for a visible label. */
  id?: string;
  className?: string;
}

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

function MinusIcon({ className = "size-3.5" }: { className?: string }) {
  return <PlainIcon name="minus" size={14} className={className} />;
}

function PlusIcon({ className = "size-3.5" }: { className?: string }) {
  return <PlainIcon name="plus" size={14} className={className} />;
}

const shake = (el: HTMLElement | null, reduced: boolean) => {
  if (!el || reduced) return;
  el.animate(
    [
      { transform: "none" },
      { transform: "translateX(-0.125rem)" },
      { transform: "translateX(0.125rem)" },
      { transform: "none" },
    ],
    { duration: DUR_MS.view, easing: "ease-out", composite: "add" },
  );
};

/**
 * − or +. Holding repeats; a click no pointer began, which is how screen readers press, is one
 * step. Out of the tab order because the arrow keys do the same from the number itself.
 */
function StepButton({
  label,
  disabled,
  onHold,
  onRelease,
  onStep,
  className,
  children,
}: {
  label: string;
  disabled: boolean;
  onHold: () => void;
  onRelease: () => void;
  onStep: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const pressed = React.useRef(false);
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        pressed.current = true;
        onHold();
      }}
      onPointerUp={(e) => {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {}
        onRelease();
      }}
      onPointerCancel={() => {
        pressed.current = false;
        onRelease();
      }}
      onClick={() => {
        if (!pressed.current) onStep();
        pressed.current = false;
      }}
      className={className}
    >
      {children}
    </button>
  );
}

export function StepperInput({
  label,
  value: controlledValue,
  defaultValue = 0,
  onValueChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  largeStep,
  unit,
  format,
  variant = "field",
  size = "default",
  disabled = false,
  name,
  id,
  className = "",
}: StepperInputProps) {
  const reduced = useReducedMotion();
  const [uncontrolledValue, setUncontrolledValue] = React.useState(defaultValue);
  const isControlled = controlledValue !== undefined;
  const currentVal = isControlled ? controlledValue : uncontrolledValue;

  const [editing, setEditing] = React.useState(false);
  const [editText, setEditText] = React.useState(String(currentVal));
  // Said after a press of − or +; the field itself reports changes made in it.
  const [said, setSaid] = React.useState("");

  const rootRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const holdTimerRef = React.useRef<number | null>(null);
  const holdIntervalRef = React.useRef<number | null>(null);
  const holdStartRef = React.useRef<number>(0);
  // The value as of the last step, so a held button counts on from it between renders.
  const latestRef = React.useRef(currentVal);
  React.useLayoutEffect(() => {
    latestRef.current = currentVal;
  });

  const effectiveLargeStep = largeStep ?? step * 10;
  const atMin = currentVal <= min;
  const atMax = currentVal >= max;

  const clamp = React.useCallback(
    (n: number) => {
      let rounded = Math.round(n / step) * step;
      // Fix floating point precision, e.g. 0.1 + 0.2
      const stepDecimals = (step.toString().split(".")[1] || "").length;
      if (stepDecimals > 0) {
        rounded = Number(rounded.toFixed(stepDecimals));
      }
      return Math.min(max, Math.max(min, rounded));
    },
    [min, max, step],
  );

  const spoken = (n: number) => `${n}${unit ? ` ${unit}` : ""}`;

  const updateVal = React.useCallback(
    (nextRaw: number) => {
      const next = clamp(nextRaw);
      if (next === latestRef.current) {
        shake(rootRef.current, reduced);
        return false;
      }
      latestRef.current = next;
      if (!isControlled) {
        setUncontrolledValue(next);
      }
      setEditText(String(next));
      onValueChange?.(next);
      return true;
    },
    [clamp, isControlled, onValueChange, reduced],
  );

  const stopHold = React.useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  const stepDelta = React.useCallback(
    (dir: 1 | -1, multiplier = 1) => {
      const delta = step * multiplier * dir;
      return updateVal(latestRef.current + delta);
    },
    [step, updateVal],
  );

  const startHold = React.useCallback(
    (dir: 1 | -1) => {
      if (disabled) return;
      stopHold();

      // Immediate first step
      const canMove = stepDelta(dir, 1);
      if (!canMove) return;

      holdStartRef.current = Date.now();

      // 300ms initial pause before rapid firing
      holdTimerRef.current = window.setTimeout(() => {
        const tick = () => {
          const elapsed = Date.now() - holdStartRef.current;
          let mult = 1;
          let intervalTime = 90;

          if (elapsed > 2400) {
            mult = Math.max(1, Math.round(effectiveLargeStep / step));
            intervalTime = 30;
          } else if (elapsed > 1200) {
            mult = Math.max(1, Math.round(effectiveLargeStep / step / 2));
            intervalTime = 55;
          }

          const ok = stepDelta(dir, mult);
          if (!ok) {
            stopHold();
            return;
          }

          holdIntervalRef.current = window.setTimeout(tick, intervalTime);
        };
        tick();
      }, 300);
    },
    [disabled, effectiveLargeStep, step, stepDelta, stopHold],
  );

  React.useEffect(() => {
    return () => stopHold();
  }, [stopHold]);

  const commitEdit = () => {
    const parsed = Number.parseFloat(editText.replace(",", "."));
    // Nothing usable typed, or the same number again: show the value as it stands.
    if (Number.isNaN(parsed) || parsed === latestRef.current) setEditText(String(currentVal));
    else if (!updateVal(parsed)) setEditText(String(latestRef.current));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const typedValue = Number.parseFloat(editText.replace(",", "."));
    // Arrows step from what is typed, not from the value it will replace.
    const from = Number.isNaN(typedValue) ? latestRef.current : typedValue;
    let next: number | null = null;
    if (e.key === "ArrowUp") next = from + step;
    else if (e.key === "ArrowDown") next = from - step;
    else if (e.key === "PageUp") next = from + effectiveLargeStep;
    else if (e.key === "PageDown") next = from - effectiveLargeStep;
    else if (e.key === "Home" && min !== -Infinity) next = min;
    else if (e.key === "End" && max !== Infinity) next = max;

    if (next !== null) {
      e.preventDefault();
      if (!updateVal(next)) setEditText(String(latestRef.current));
    } else if (e.key === "Enter") {
      e.preventDefault();
      commitEdit();
    } else if (e.key === "Escape" && editText !== String(currentVal)) {
      // The first Escape puts the number back; the next belongs to whatever holds the field.
      e.preventDefault();
      e.stopPropagation();
      setEditText(String(currentVal));
    }
  };

  const announce = () => setSaid(spoken(latestRef.current));
  const hold = (dir: 1 | -1) => {
    startHold(dir);
    announce();
  };
  const release = () => {
    stopHold();
    announce();
  };
  const stepOnce = (dir: 1 | -1) => {
    stepDelta(dir);
    announce();
  };

  const isSmall = size === "sm";
  const hCls = isSmall ? "h-[var(--field-height-sm)]" : "h-[var(--field-height)]";
  const btnW = isSmall ? "w-7" : "w-8";
  const roundedCls = variant === "pill" ? "rounded-full" : "rounded-[var(--radius-control)]";

  const stepClass = `hit-area-y relative flex ${btnW} h-full shrink-0 items-center justify-center ${variant === "pill" ? "rounded-full" : "rounded-[var(--radius-md)]"} text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-30 cursor-pointer disabled:cursor-default touch-manipulation`;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      className={`inline-flex ${hCls} items-center border border-input bg-background p-0.5 select-none ${roundedCls} transition-[box-shadow,border-color] duration-[var(--dur-quick)] has-focus-visible:border-ring has-focus-visible:ring-2 has-focus-visible:ring-ring ${disabled ? "opacity-50 pointer-events-none" : ""} ${className}`}
    >
      {/* Hidden input for HTML form submissions */}
      {name && <input type="hidden" name={name} value={currentVal} />}

      <StepButton
        label={`Decrease ${label}`}
        disabled={disabled || atMin}
        onHold={() => hold(-1)}
        onRelease={release}
        onStep={() => stepOnce(-1)}
        className={stepClass}
      >
        <MinusIcon />
      </StepButton>

      {/* One field for reading and typing. At rest the rolling number lies over its text. */}
      <div className="relative flex h-full min-w-[3.25rem] flex-1 items-center justify-center px-2 font-mono text-[13px] tabular-nums text-foreground">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="spinbutton"
          inputMode={min < 0 ? "text" : Number.isInteger(step) ? "numeric" : "decimal"}
          autoComplete="off"
          disabled={disabled}
          value={editing ? editText : String(currentVal)}
          aria-label={label}
          aria-valuenow={currentVal}
          aria-valuemin={min === -Infinity ? undefined : min}
          aria-valuemax={max === Infinity ? undefined : max}
          aria-valuetext={unit ? spoken(currentVal) : undefined}
          onFocus={(e) => {
            setEditText(String(currentVal));
            setEditing(true);
            e.currentTarget.select();
          }}
          onChange={(e) => setEditText(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            commitEdit();
            setEditing(false);
          }}
          className={`absolute inset-0 size-full cursor-text rounded-[inherit] bg-transparent text-center font-mono text-[13px] tabular-nums outline-none ${editing ? "text-foreground" : "text-transparent"}`}
        />
        <div
          className={`pointer-events-none flex items-baseline gap-1 ${editing ? "invisible" : ""}`}
          aria-hidden="true"
        >
          <NumberRoll value={currentVal} format={format} duration={DUR_MS.view} />
          {unit && <span className="font-sans text-xs text-muted-foreground">{unit}</span>}
        </div>
        <span className="sr-only" role="status">
          {said}
        </span>
      </div>

      <StepButton
        label={`Increase ${label}`}
        disabled={disabled || atMax}
        onHold={() => hold(1)}
        onRelease={release}
        onStep={() => stepOnce(1)}
        className={stepClass}
      >
        <PlusIcon />
      </StepButton>
    </div>
  );
}
