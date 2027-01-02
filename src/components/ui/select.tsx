"use client";

import * as React from "react";
import { Field, useFieldIds, useShake } from "@/components/ui/field";
import { PillSelect, type PillOption, type PillSelectProps } from "@/components/ui/pill-select";

/* ─────────────────────────────────────────────────────────
 * SELECT: a choice from a list, never the browser's dropdown
 *
 *   open     the control grows into its list (size and corners ease)
 *            from the edge it lines up with; upward when there's
 *            no room below; long lists scroll
 *   pick     the list folds back into the control and the label
 *            morphs to the choice, which carries a drawn check
 *   keys     arrows glide a highlight, typing finds an option,
 *            Enter picks, Escape folds it back
 *
 * The list lives in a portal, so no toolbar, card or scroller
 * clips it. Labelled and hinted like every other field.
 * ───────────────────────────────────────────────────────── */

export type SelectOption = PillOption;

export interface SelectProps extends Omit<PillSelectProps, "label" | "value" | "onValueChange"> {
  /** Shown above; also the accessible name. */
  label: string;
  /** Hide the label visually (it stays the accessible name). */
  hideLabel?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  id?: string;
  required?: boolean;
}

export function Select({
  label,
  hideLabel,
  hint,
  error,
  value,
  defaultValue = null,
  onValueChange,
  id,
  className = "",
  block = true,
  size = "md",
  required,
  ...props
}: SelectProps) {
  const ids = useFieldIds(id);
  const [own, setOwn] = React.useState<string | null>(defaultValue);
  const current = value !== undefined ? value : own;
  const shakeRef = useShake<HTMLDivElement>(!!error);
  const describedBy = error ? ids.error : hint ? ids.hint : undefined;
  return (
    <Field
      id={ids.id}
      label={hideLabel ? undefined : label}
      hint={hint}
      error={error}
      required={required}
      className={className}
    >
      <div ref={shakeRef} className={block ? "w-full" : "inline-flex"}>
        <PillSelect
          {...props}
          id={ids.id}
          invalid={!!error}
          describedBy={describedBy}
          required={required}
          block={block}
          size={size}
          label={label}
          value={current}
          onValueChange={(v) => {
            if (value === undefined) setOwn(v);
            onValueChange?.(v);
          }}
        />
      </div>
    </Field>
  );
}

export default Select;
