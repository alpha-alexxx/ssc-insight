"use client";

import * as React from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { cva } from "class-variance-authority";
import { cn } from "@/components/ui/class-names";
import { NumberRoll } from "@/components/ui/number-roll";
import { TextMorph } from "@/components/ui/text-morph";
import { DUR, EASE_OUT, useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * BADGE: a status, a tag or a count
 *
 *   shadcn   variant + asChild form the base API, data-slot
 *            keeps the usual badge anatomy
 *   tone     the existing semantic tones stay available for
 *            neutral / primary / success / warning / danger
 *   status   "Pending" → "Paid": the colours ease across and the
 *            word morphs, letters both share stay put
 *   live     a dot that breathes a ring outward (for "Live",
 *            "Building"); it rests when nothing is happening
 *   count    numbers roll the way they changed and cap at 99+;
 *            a count that drops to zero folds away
 * ───────────────────────────────────────────────────────── */

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";
export type BadgeSize = "sm" | "md";

const FILL: Record<BadgeTone, string> = {
  neutral: "bg-muted text-foreground",
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-destructive/10 text-destructive",
};

const LINE: Record<BadgeTone, string> = {
  neutral: "border-border text-foreground",
  primary: "border-primary/40 text-primary",
  success: "border-success/40 text-success",
  warning: "border-warning/45 text-warning",
  danger: "border-destructive/40 text-destructive",
};

const DOT: Record<BadgeTone, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

const VARIANT_DOT: Record<BadgeVariant, string> = {
  default: "bg-primary-foreground",
  secondary: "bg-secondary-foreground",
  destructive: "bg-destructive-foreground",
  outline: "bg-foreground",
  ghost: "bg-foreground",
  link: "bg-primary",
};

export const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-attached overflow-hidden rounded-full border border-transparent text-xs font-medium whitespace-nowrap tabular-nums transition-[color,box-shadow,background-color] duration-[var(--dur-view)] ease-[cubic-bezier(0.16,1,0.3,1)] focus-ring aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary: "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "bg-destructive text-destructive-foreground focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 [a&]:hover:bg-destructive/90",
        outline:
          "border-border bg-transparent text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        ghost:
          "bg-transparent text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        link: "bg-transparent text-primary underline-offset-4 [a&]:hover:underline",
      },
      tone: {
        neutral: "",
        primary: "",
        success: "",
        warning: "",
        danger: "",
      },
      outline: { true: "", false: "" },
      size: {
        sm: "h-5 min-w-5 px-2",
        md: "h-6 min-w-6 px-2",
      },
    },
    compoundVariants: [
      { tone: "neutral", outline: false, class: FILL.neutral },
      { tone: "primary", outline: false, class: FILL.primary },
      { tone: "success", outline: false, class: FILL.success },
      { tone: "warning", outline: false, class: FILL.warning },
      { tone: "danger", outline: false, class: FILL.danger },
      { tone: "neutral", outline: true, class: LINE.neutral },
      { tone: "primary", outline: true, class: LINE.primary },
      { tone: "success", outline: true, class: LINE.success },
      { tone: "warning", outline: true, class: LINE.warning },
      { tone: "danger", outline: true, class: LINE.danger },
    ],
    defaultVariants: { size: "md" },
  },
);

export interface BadgeProps extends Omit<React.ComponentProps<"span">, "children"> {
  children?: React.ReactNode;
  /** shadcn badge variants: default, secondary, destructive, outline, ghost, link. */
  variant?: BadgeVariant;
  /** Semantic tone variants used by the workspace; ignored when `variant` is set. */
  tone?: BadgeTone;
  /** Hairline only, no fill; ignored when `variant` is set. */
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
  size?: BadgeSize;
  /** Render the single child element (e.g. an `<a>`) as the badge root. */
  asChild?: boolean;
}

type BadgeRootProps = React.ComponentProps<"span"> & {
  "data-slot"?: string;
  "data-variant"?: string;
  "data-tone"?: string;
  "data-outline"?: string;
  "data-size"?: string;
};

function BadgeText({ children }: { children: React.ReactNode }) {
  return typeof children === "string" ? <TextMorph>{children}</TextMorph> : <>{children}</>;
}

export function Badge({
  children,
  variant,
  tone = "neutral",
  outline = false,
  dot,
  count,
  max = 99,
  showZero,
  icon,
  trailing,
  size = "md",
  asChild = false,
  className,
  ...props
}: BadgeProps) {
  const reduced = useInteractionReducedMotion();
  const isCount = count !== undefined;
  const hidden = isCount && count <= 0 && !showZero;
  const child = asChild && React.isValidElement(children) ? children : null;
  const label = child ? (child.props as { children?: React.ReactNode }).children : children;
  const dotClass = variant ? VARIANT_DOT[variant] : DOT[tone];

  const content = (
    <>
      {dot && (
        <span className="relative flex size-1.5 shrink-0">
          {dot === "pulse" && !reduced && (
            <span
              className={`absolute inset-0 rounded-full ${dotClass} [animation:ui-ping_1.6s_cubic-bezier(0,0,0.2,1)_infinite]`}
            />
          )}
          <span
            className={`relative size-1.5 rounded-full transition-colors duration-[var(--dur-view)] ${dotClass}`}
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
        label !== undefined && label !== null && label !== "" && <BadgeText>{label}</BadgeText>
      )}
      {trailing}
    </>
  );

  const badgeProps: BadgeRootProps = {
    ...props,
    "data-slot": "badge",
    "data-variant": variant,
    "data-tone": variant ? undefined : tone,
    "data-outline": variant ? undefined : outline ? "true" : undefined,
    "data-size": size,
    className: cn(
      variant ? badgeVariants({ variant, size }) : badgeVariants({ tone, outline, size }),
      isCount && "justify-center",
      className,
    ),
  };

  let badge: React.ReactElement;
  if (child) {
    const childProps = child.props as React.ComponentProps<"span">;
    const slotProps = mergeProps(childProps, badgeProps);
    slotProps.children = content;
    slotProps.className = cn(badgeProps.className, childProps.className);
    badge = React.cloneElement(child, slotProps);
  } else {
    badge = <span {...badgeProps}>{content}</span>;
  }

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
          : `grid-template-columns ${DUR.view} ${EASE_OUT}, opacity ${DUR.quick} ${EASE_OUT}, scale ${DUR.view} ${EASE_OUT}`,
      }}
    >
      <span className="min-w-0 overflow-hidden">{badge}</span>
    </span>
  );
}

export default Badge;
