"use client";

import * as React from "react";
import {
  DUR,
  DUR_MS,
  EASE_OUT,
  useInteractionReducedMotion,
} from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * FIELD: the column every text control sits in
 *
 *   label    above, with an optional aside on the right (a count)
 *   hint     under the control while all is well
 *   error    takes the hint's place: the hint folds away, the
 *            error takes its line, the control gives one small shake
 *
 * Shared by input, textarea, password, search and select so the
 * whole family has one surface, one focus ring and one error.
 * ───────────────────────────────────────────────────────── */

export interface FieldProps {
  id: string;
  label?: React.ReactNode;
  /** Right side of the label row, e.g. a character count. */
  aside?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

export type FieldSize = "sm" | "md";

/**
 * The surface of a text control: a line that darkens on hover and turns to the ring on focus.
 * The resting line uses `--input`, which holds 3:1 against the page; `--border` is decorative.
 */
export function fieldSurface({
  invalid,
  disabled,
  round = true,
}: {
  invalid?: boolean;
  disabled?: boolean;
  /** One line on the control radius; `false` for a field that grows taller. */
  round?: boolean;
}) {
  const ring = invalid
    ? "shadow-[inset_0_0_0_1px_var(--destructive-text)] focus-within:shadow-[inset_0_0_0_1px_var(--destructive-text),0_0_0_3px_color-mix(in_oklab,var(--destructive)_14%,transparent)]"
    : "shadow-[inset_0_0_0_1px_var(--input)] [&:not(:focus-within)]:hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--foreground)_24%,var(--input))] focus-within:shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_color-mix(in_oklab,var(--ring)_16%,transparent)]";
  return `relative flex w-full items-center bg-background text-foreground transition-[box-shadow,background-color,opacity] duration-[var(--dur-quick)] ease-[cubic-bezier(0.16,1,0.3,1)] ${round ? "rounded-[var(--radius-control)]" : "rounded-[var(--radius-panel)]"} ${ring} ${
    disabled ? "pointer-events-none opacity-50" : ""
  }`;
}

/** ids for the control's label, hint and error. */
export function useFieldIds(id?: string) {
  const auto = React.useId();
  const base = id ?? auto;
  return { id: base, hint: `${base}-hint`, error: `${base}-error` };
}

/** One short shake whenever `on` turns true (an error arrives). */
export function useShake<T extends HTMLElement>(on: boolean) {
  const ref = React.useRef<T>(null);
  const reduced = useInteractionReducedMotion();
  React.useEffect(() => {
    if (!on || reduced) return;
    ref.current?.animate(
      [
        { transform: "none" },
        { transform: "translateX(-0.125rem)" },
        { transform: "translateX(0.125rem)" },
        { transform: "none" },
      ],
      { duration: DUR_MS.view, easing: "ease-out" },
    );
  }, [on, reduced]);
  return ref;
}

/** Sets a native input's value so React's onChange still fires (clear buttons, pickers). */
export function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * A line under the control that folds open and closed. It keeps its last words while closing,
 * hidden from assistive technology at once, and leaves the tree when the fold is done.
 */
function Line({
  show,
  children,
  id,
  tone,
  reduced,
}: {
  show: boolean;
  children: React.ReactNode;
  id: string;
  tone: string;
  reduced: boolean;
}) {
  const [kept, setKept] = React.useState(children);
  const [mounted, setMounted] = React.useState(show);
  if (show && children !== kept) setKept(children);
  if (show && !mounted) setMounted(true);

  React.useEffect(() => {
    if (show || !mounted) return;
    const timer = window.setTimeout(() => setMounted(false), reduced ? 0 : DUR_MS.view);
    return () => window.clearTimeout(timer);
  }, [show, mounted, reduced]);

  return (
    <div
      className="grid"
      aria-hidden={show ? undefined : true}
      style={{
        gridTemplateRows: show ? "1fr" : "0fr",
        transition: reduced ? "none" : `grid-template-rows ${DUR.view} ${EASE_OUT}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">
        {(show || mounted) && (
          <p
            id={show ? id : undefined}
            data-slot="field-message"
            className={`pt-attached pl-control-x text-caption leading-snug ${tone}`}
            style={{
              opacity: show ? 1 : 0,
              transition: reduced ? "none" : `opacity ${DUR.quick} ${EASE_OUT}`,
            }}
          >
            {show ? children : kept}
          </p>
        )}
      </div>
    </div>
  );
}

export function Field({
  id,
  label,
  aside,
  hint,
  error,
  required,
  className = "",
  children,
}: FieldProps) {
  const reduced = useInteractionReducedMotion();
  const ids = { hint: `${id}-hint`, error: `${id}-error` };
  return (
    <div data-slot="field" className={`flex w-full flex-col ${className}`}>
      {(label || aside) && (
        <div
          data-slot="field-label-row"
          className="flex items-baseline justify-between gap-related px-control-x pb-control-y"
        >
          {label && (
            <label
              htmlFor={id}
              data-slot="field-label"
              className="text-[13px] font-medium text-foreground"
            >
              {label}
              {required && (
                <span aria-hidden="true" className="ml-attached text-muted-foreground">
                  *
                </span>
              )}
            </label>
          )}
          {aside && (
            <span
              data-slot="field-aside"
              className="text-[12px] tabular-nums text-muted-foreground"
            >
              {aside}
            </span>
          )}
        </div>
      )}
      {children}
      <Line show={!error && !!hint} id={ids.hint} tone="text-muted-foreground" reduced={reduced}>
        {hint}
      </Line>
      <Line show={!!error} id={ids.error} tone="text-destructive" reduced={reduced}>
        {error}
      </Line>
    </div>
  );
}

export default Field;
