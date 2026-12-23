"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/class-names";
import { NumberRoll } from "@/components/ui/number-roll";
import { TextMorph } from "@/components/ui/text-morph";
import { EASE_OUT, useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * BADGE: a status, a tag or a count
 *
 *   status   "Pending" → "Paid": the colours ease across and the
 *            word morphs, letters both share staying put
 *   live     a dot that breathes a ring outward (for "Live",
 *            "Building"); it rests when nothing is happening
 *   count    numbers roll the way they changed and cap at 99+;
 *            a count that drops to zero folds away
 * ───────────────────────────────────────────────────────── */

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";

export interface BadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  children?: string;
  tone?: BadgeTone;
  /** Hairline only, no fill. */
  outline?: boolean;
  /** A dot before the text; `pulse` makes it breathe. */
  dot?: boolean | "pulse";
  /** A number instead of text: rolls, caps at `max`, folds away at 0 unless `showZero`. */
  count?: number;
  max?: number;
  showZero?: boolean;
  icon?: React.ReactNode;
  /** Optional action or decoration after the label, e.g. a remove button. */
  trailing?: React.ReactNode;
  /** 20px or 24px tall. */
  size?: "sm" | "md";
}

export const badgeVariants = cva(
  "inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-medium tabular-nums transition-[background-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] [&_svg]:size-3",
  {
    variants: {
      size: {
        sm: "h-5 min-w-5 gap-attached px-2 text-xs",
        md: "h-6 min-w-6 gap-attached px-2 text-xs",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type BadgeSize = NonNullable<VariantProps<typeof badgeVariants>["size"]>;

const FILL: Record<BadgeTone, string> = {
  neutral: "bg-muted text-foreground",
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
};
const LINE: Record<BadgeTone, string> = {
  neutral: "text-foreground shadow-[inset_0_0_0_1px_var(--border)]",
  primary:
    "text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_40%,transparent)]",
  success:
    "text-success shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-success)_40%,transparent)]",
  warning:
    "text-warning shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-warning)_45%,transparent)]",
  danger:
    "text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_40%,transparent)]",
};
const DOT: Record<BadgeTone, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

export function Badge({
  children,
  tone = "neutral",
  outline,
  dot,
  count,
  max = 99,
  showZero,
  icon,
  trailing,
  size = "md",
  className = "",
  ...props
}: BadgeProps) {
  const reduced = useInteractionReducedMotion();
  const isCount = count !== undefined;
  const hidden = isCount && count <= 0 && !showZero;

  const badge = (
    <span
      data-slot="badge"
      data-size={size}
      data-tone={tone}
      data-outline={outline || undefined}
      className={cn(
        badgeVariants({ size }),
        isCount && "justify-center",
        outline ? LINE[tone] : FILL[tone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span className="relative flex size-1.5 shrink-0">
          {dot === "pulse" && !reduced && (
            <span
              className={`absolute inset-0 rounded-full ${DOT[tone]} [animation:ui-ping_1.6s_cubic-bezier(0,0,0.2,1)_infinite]`}
            />
          )}
          <span
            className={`relative size-1.5 rounded-full transition-colors duration-300 ${DOT[tone]}`}
          />
        </span>
      )}
      {icon}
      {isCount ? (
        count > max ? (
          <span>
            <NumberRoll value={max} />+
          </span>
        ) : (
          <NumberRoll value={Math.max(0, count)} />
        )
      ) : (
        children && <TextMorph>{children}</TextMorph>
      )}
      {trailing}
    </span>
  );

  if (!isCount) return badge;
  // A count folds away at zero instead of blinking out.
  return (
    <span
      className="inline-grid"
      aria-hidden={hidden || undefined}
      style={{
        gridTemplateColumns: hidden ? "0fr" : "1fr",
        opacity: hidden ? 0 : 1,
        scale: hidden && !reduced ? "0.6" : "1",
        transition: reduced
          ? "none"
          : `grid-template-columns 320ms ${EASE_OUT}, opacity 200ms ${EASE_OUT}, scale 320ms ${EASE_OUT}`,
      }}
    >
      <span className="min-w-0 overflow-hidden">{badge}</span>
    </span>
  );
}

export default Badge;
