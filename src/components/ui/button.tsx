"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";
import { useIconDrive } from "@/components/ui/icon-drive";
import { TextMorph } from "@/components/ui/text-morph";
import {
  DUR,
  DUR_MS,
  EASE_OUT,
  INTERACTION_PRESS,
  interactionIcon,
} from "@/components/ui/ui-interaction-motion";
import styles from "@/components/ui/button.module.css";

export type ButtonVariant =
  "primary" | "brand" | "secondary" | "outline" | "ghost" | "destructive" | "link";

export type ButtonSize = "xs" | "sm" | "md" | "lg" | "icon";
export type ActionStatus = "idle" | "pending" | "success" | "error";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: React.Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  status?: ActionStatus;
  /**
   * Custom labels for each state when using status/async flows. Without a `pending` label the
   * button keeps its own children while it works.
   */
  statusLabels?: Partial<Record<ActionStatus, string>>;
  /** Automatically reset back to idle after success/error (ms). Default 1800ms. */
  resetAfter?: number;
  onReset?: () => void;
  icon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  /** Shorter single-line wording below the phone breakpoint. */
  compactLabel?: React.ReactNode;
}

const FOCUS = "focus-ring";

export const buttonVariants = cva(
  "relative inline-flex cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-[var(--radius-control)] font-medium disabled:cursor-default disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "tonal-action bg-primary text-primary-foreground hover:bg-primary/90",
        brand: "tonal-action bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-card text-foreground shadow-[inset_0_0_0_1px_var(--border)] hover:bg-accent",
        outline:
          "bg-transparent text-foreground shadow-[inset_0_0_0_1px_var(--border)] hover:bg-accent",
        ghost: "bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
        destructive:
          "bg-destructive/10 text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_30%,transparent)] hover:bg-destructive/15",
        link: "font-normal bg-transparent text-primary underline-offset-4 hover:underline",
      },
      // Geometry is resolved by button.module.css through the spacing scale
      // and touch target. Keep the size table here for the shadcn-style
      // variant API and data attributes.
      size: {
        xs: "",
        sm: "",
        md: "",
        lg: "",
        icon: "",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;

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

/**
 * Outcome words that are true of any action. There is no pending word here on purpose: the
 * button cannot know whether it is saving, deleting or retrying, so without
 * `statusLabels.pending` it keeps the caller's own label beside the spinner.
 */
const DEFAULT_LABELS: Partial<Record<ActionStatus, string>> = {
  success: "Done",
  error: "Try again",
};

/** The words inside a label, for the live region. */
function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node))
    return textOf(node.props.children);
  return "";
}

/**
 * Hairline Button: high-craft tactile action primitive on the shared control radius,
 * StatusButton visual parity, self-drawing checkmark morphs, TextMorph label transitions,
 * and error shake physics.
 */
export function Button({
  ref,
  variant = "primary",
  size = "md",
  loading = false,
  status,
  statusLabels,
  resetAfter = 1800,
  onReset,
  disabled = false,
  icon,
  trailingIcon,
  compactLabel,
  className = "",
  children,
  onClick,
  ...props
}: ButtonProps) {
  const innerRef = React.useRef<HTMLButtonElement | null>(null);
  const reduced = useReducedMotion();

  React.useImperativeHandle(ref, () => innerRef.current as HTMLButtonElement);

  // Normalize status from explicit prop or loading boolean
  const currentStatus: ActionStatus = status ?? (loading ? "pending" : "idle");
  const isAsyncFlow = status !== undefined || loading;

  // A status may bring its own words; otherwise the caller's label stays.
  const statusLabel = isAsyncFlow
    ? (statusLabels?.[currentStatus] ?? DEFAULT_LABELS[currentStatus])
    : undefined;
  const announcement =
    currentStatus === "idle"
      ? ""
      : (statusLabel ?? [textOf(children), "in progress"].filter(Boolean).join(", "));

  // Auto-reset timer for success or error states
  React.useEffect(() => {
    if ((currentStatus !== "success" && currentStatus !== "error") || !onReset) return;
    const timer = window.setTimeout(onReset, resetAfter);
    return () => window.clearTimeout(timer);
  }, [currentStatus, onReset, resetAfter]);

  // Error state horizontal shake
  React.useEffect(() => {
    if (currentStatus !== "error" || reduced) return;
    innerRef.current?.animate(
      [
        { transform: "none" },
        { transform: "translateX(-0.3em)" },
        { transform: "translateX(0.3em)" },
        { transform: "translateX(-0.15em)" },
        { transform: "none" },
      ],
      { duration: DUR_MS.view, easing: "ease-out" },
    );
  }, [currentStatus, reduced]);

  const isBusy = currentStatus === "pending";
  const isInert = disabled || isBusy;

  // The button owns the gesture: any animated icon anywhere inside it plays
  // when the whole button is hovered or tapped, not just within the glyph's
  // own box. `Scope` publishes the drive registry to descendant icons.
  const { triggers, Scope } = useIconDrive();

  // Icon slot state: open if an icon was provided, or if in async status
  const showLeadingSlot =
    size !== "icon" && (Boolean(icon) || (isAsyncFlow && currentStatus !== "idle"));

  const icons: Record<ActionStatus, React.ReactNode> = {
    idle: icon,
    pending: isBusy ? <Icon name="loading" size={14} /> : null,
    success: (
      <span className={variant === "primary" ? "text-primary-foreground" : "text-success"}>
        <Icon name="check" size={14} active={currentStatus === "success"} animateOnHover={false} />
      </span>
    ),
    error: (
      <span className="text-destructive">
        <Icon name="danger" size={14} />
      </span>
    ),
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isInert) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };

  // Tap drives the icons too — replay on every press, then run the action.
  const onButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggers.onClick?.();
    handleClick(e);
  };

  // Tone shifts for error states
  const toneClass = cn(
    buttonVariants({ variant, size }),
    FOCUS,
    variant === "link" ? "transition-colors" : INTERACTION_PRESS,
    currentStatus === "error" &&
      "bg-destructive/10 text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_30%,transparent)]",
    size === "icon" && styles.iconOnly,
    variant === "link" && styles.link,
  );

  return (
    <>
      {/* The button owns the hover, so an icon anywhere inside it animates
          when the whole button is hovered, not just the glyph's own box.
          `Scope` renders only a context provider — the element stays a
          plain <button>. */}
      <Scope>
        <button
          {...triggers}
          ref={innerRef}
          type={props.type ?? "button"}
          disabled={disabled}
          aria-disabled={isInert ? true : undefined}
          aria-busy={isBusy ? true : undefined}
          onClick={onButtonClick}
          data-slot="button"
          data-size={size}
          data-variant={variant}
          className={cn(styles.geometry, toneClass, className)}
          {...props}
        >
          {/* Leading icon/status slot: em-based glyph with tokenized spacing */}
          {size !== "icon" && (
            <span
              aria-hidden="true"
              className="relative flex shrink-0 items-center justify-center overflow-hidden"
              style={{
                inlineSize: showLeadingSlot ? "var(--button-icon-size)" : 0,
                blockSize: "var(--button-icon-size)",
                marginInlineEnd: showLeadingSlot ? "var(--button-icon-gap)" : 0,
                transition: reduced
                  ? "none"
                  : `inline-size ${DUR.view} ${EASE_OUT}, margin-inline-end ${DUR.view} ${EASE_OUT}`,
              }}
            >
              {(Object.keys(icons) as ActionStatus[]).map((st) => (
                <span
                  key={st}
                  className="absolute inset-0 flex items-center justify-center"
                  style={interactionIcon(st === currentStatus, reduced)}
                >
                  {icons[st]}
                </span>
              ))}
            </span>
          )}

          {/* Icon-only mode: the same stacked layers, so the icon never hard-swaps. */}
          {size === "icon" && (
            <span aria-hidden="true" className={`${styles.glyph} relative shrink-0`}>
              {(Object.keys(icons) as ActionStatus[]).map((st) => (
                <span
                  key={st}
                  className="absolute inset-0 flex items-center justify-center"
                  style={interactionIcon(st === currentStatus, reduced)}
                >
                  {st === "idle" ? (icon ?? children) : icons[st]}
                </span>
              ))}
            </span>
          )}

          {/* Text Label: uses TextMorph for silky label transitions */}
          {size !== "icon" && (
            <span className="inline-flex items-center whitespace-nowrap">
              {statusLabel !== undefined ? (
                <TextMorph>{statusLabel}</TextMorph>
              ) : compactLabel ? (
                <>
                  <span className="sm:hidden">{compactLabel}</span>
                  <span className="hidden sm:inline">
                    {typeof children === "string" ? <TextMorph>{children}</TextMorph> : children}
                  </span>
                </>
              ) : typeof children === "string" ? (
                <TextMorph>{children}</TextMorph>
              ) : (
                children
              )}
            </span>
          )}

          {/* Trailing Icon with guaranteed calibrated spacing */}
          {trailingIcon && size !== "icon" && (
            <span
              aria-hidden="true"
              className="inline-flex shrink-0 items-center justify-center"
              style={{ marginInlineStart: "var(--button-icon-gap)" }}
            >
              {trailingIcon}
            </span>
          )}
        </button>
      </Scope>

      {/* Screen Reader live region outside button */}
      {isAsyncFlow && (
        <span role="status" aria-live="polite" className="sr-only">
          {announcement}
        </span>
      )}
    </>
  );
}

export default Button;
