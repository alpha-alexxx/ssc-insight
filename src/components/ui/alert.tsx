"use client";

import * as React from "react";
import { cn } from "@/components/ui/class-names";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import {
  DUR,
  DUR_MS,
  EASE_OUT,
  INTERACTION_FOCUS,
  INTERACTION_PRESS,
  interactionIcon,
  useInteractionReducedMotion,
} from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * ALERT: a message that sits in the page
 *
 *   tone     info, success, warning or danger: the tint, line and
 *            icon ease across when the tone changes (a sync that
 *            goes from "Syncing" to "Synced"), the icon swapping
 *            through a blur
 *   dismiss  the ✕ folds the alert away: it fades and lifts while
 *            its height closes, so the content below slides up
 *            instead of jumping
 *   action   an optional button on the right (or under it on
 *            narrow cards)
 * ───────────────────────────────────────────────────────── */

export type AlertTone = "info" | "success" | "warning" | "danger";

export interface AlertProps {
  tone?: AlertTone;
  title: React.ReactNode;
  children?: React.ReactNode;
  /** A button or link at the end. */
  action?: React.ReactNode;
  /** Show a ✕; called after the alert has folded away. */
  onDismiss?: () => void;
  /** Hide it (folds away) without unmounting. */
  hidden?: boolean;
  /** Replace the tone's icon. */
  icon?: React.ReactNode;
  className?: string;
}

const TONE: Record<AlertTone, string> = {
  info: "bg-card shadow-[inset_0_0_0_1px_var(--border)] text-foreground",
  success:
    "bg-success/10 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-success)_30%,transparent)] text-foreground",
  warning:
    "bg-warning/10 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-warning)_35%,transparent)] text-foreground",
  danger:
    "bg-destructive/10 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_30%,transparent)] text-foreground",
};
const ICON_TONE: Record<AlertTone, string> = {
  info: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
};

const ICONS: Record<AlertTone, IconName> = {
  info: "info",
  success: "success",
  warning: "warning",
  danger: "danger",
};

export function Alert({
  tone = "info",
  title,
  children,
  action,
  onDismiss,
  hidden: hiddenProp,
  icon,
  className = "",
}: AlertProps) {
  const reduced = useInteractionReducedMotion();
  const [dismissed, setDismissed] = React.useState(false);
  const hidden = hiddenProp || dismissed;

  React.useEffect(() => {
    if (!dismissed) return;
    const timer = window.setTimeout(() => onDismiss?.(), reduced ? 0 : DUR_MS.view);
    return () => window.clearTimeout(timer);
  }, [dismissed, onDismiss, reduced]);

  return (
    <div
      className="grid w-full"
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      style={{
        gridTemplateRows: hidden ? "0fr" : "1fr",
        transition: reduced ? "none" : `grid-template-rows ${DUR.view} ${EASE_OUT}`,
      }}
    >
      <div className="min-h-0 overflow-hidden [clip-path:inset(-2px)]">
        <div
          role={tone === "danger" || tone === "warning" ? "alert" : "status"}
          data-slot="alert"
          data-tone={tone}
          className={cn(
            "@container flex items-start gap-grouped rounded-xl p-region transition-[background-color,box-shadow] duration-[var(--dur-view)]",
            TONE[tone],
            className,
          )}
          style={{
            opacity: hidden ? 0 : 1,
            translate: hidden && !reduced ? "0 -6px" : "0 0",
            scale: hidden && !reduced ? "0.98" : "1",
            transition: reduced
              ? "none"
              : `opacity ${DUR.quick} ${EASE_OUT}, translate ${DUR.view} ${EASE_OUT}, scale ${DUR.view} ${EASE_OUT}, background-color ${DUR.view}, box-shadow ${DUR.view}`,
          }}
        >
          <span
            className={`relative mt-px size-4 shrink-0 transition-colors duration-[var(--dur-view)] ${ICON_TONE[tone]}`}
            aria-hidden="true"
          >
            {icon
              ? icon
              : (Object.keys(ICONS) as AlertTone[]).map((t) => (
                  <span
                    key={t}
                    className="absolute inset-0 flex items-center justify-center"
                    style={interactionIcon(t === tone, reduced)}
                  >
                    <Icon
                      name={ICONS[t]}
                      size={16}
                      className="size-4"
                      active={t === tone}
                      animateOnHover={false}
                    />
                  </span>
                ))}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-grouped @md:flex-row @md:items-start @md:justify-between">
            <div className="flex min-w-0 flex-col gap-attached">
              <p className="text-body font-medium leading-5">{title}</p>
              {children && (
                <div className="text-[13px] leading-relaxed text-muted-foreground">{children}</div>
              )}
            </div>
            {action && <div className="flex shrink-0 items-center gap-related">{action}</div>}
          </div>
          {onDismiss && (
            <IconDriveButton
              type="button"
              aria-label="Dismiss"
              onClick={() => setDismissed(true)}
              className={`hit-area relative -mr-1 -mt-1 flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground cursor-pointer hover:bg-accent hover:text-foreground ${INTERACTION_PRESS} ${INTERACTION_FOCUS}`}
            >
              <Icon name="close" size={14} className="size-3.5" />
            </IconDriveButton>
          )}
        </div>
      </div>
    </div>
  );
}

export default Alert;
