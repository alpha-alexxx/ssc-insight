"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PlainIcon, type IconName } from "@/components/ui/icon";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  mutateNotification,
  notificationKeys,
  notificationQueryOptions,
} from "@/features/workspace/notification-queries";
import type {
  NotificationActivityItem,
  NotificationMutation,
} from "@/features/workspace/notifications-types";
import { cn } from "@/components/ui/class-names";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-stack";

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function outcomeIcon(item: NotificationActivityItem): IconName {
  if (item.outcome === "error") return "warning";
  if (item.kind === "backup") return "storage";
  if (item.kind === "ai") return "sparkles";
  return "check";
}

function AttentionRow({
  item,
  onClose,
}: {
  item: {
    key: string;
    kind: "overdue" | "due-today" | "target-gap";
    title: string;
    detail: string;
    href: string;
    contextLabel?: string;
  };
  onClose: () => void;
}) {
  return (
    <li>
      <Link
        href={item.href}
        onClick={onClose}
        className="focus-ring group flex min-h-12 items-start gap-related rounded-[var(--radius-control)] px-related py-2 transition-colors hover:bg-accent/60 motion-reduce:transition-none"
      >
        <span
          className={cn(
            "mt-0.5 grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)]",
            item.kind === "overdue" ? "bg-warning/12 text-warning" : "bg-primary/10 text-primary",
          )}
        >
          <PlainIcon
            name={
              item.kind === "overdue"
                ? "warning"
                : item.kind === "due-today"
                  ? "todayPlan"
                  : "target"
            }
            size={14}
            tone="current"
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium leading-5 text-foreground">
            {item.title}
          </span>
          <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
            {item.detail}
          </span>
        </span>
        <PlainIcon
          name="chevronRight"
          size={14}
          tone="current"
          className="mt-1 shrink-0 text-muted-foreground opacity-60 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
        />
      </Link>
    </li>
  );
}

function ActivityRow({
  item,
  busy,
  mobile,
  mutate,
  onClose,
}: {
  item: NotificationActivityItem;
  busy: boolean;
  mobile: boolean;
  mutate: (input: NotificationMutation) => void;
  onClose: () => void;
}) {
  const content = (
    <>
      <span
        className={cn(
          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)]",
          item.outcome === "error"
            ? "bg-destructive/10 text-destructive"
            : "bg-accent text-muted-foreground",
        )}
      >
        <PlainIcon name={outcomeIcon(item)} size={14} tone="current" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-related">
          <span className="truncate text-sm font-medium leading-5 text-foreground">
            {item.title}
          </span>
          {!item.read && (
            <span aria-label="Unread" className="size-1.5 shrink-0 rounded-full bg-primary" />
          )}
        </span>
        {item.detail && (
          <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
            {item.detail}
          </span>
        )}
        <span className="mt-1 flex flex-wrap items-center gap-x-related gap-y-0.5 text-xs leading-4 text-muted-foreground">
          <time dateTime={item.occurredAt}>{DATE_FORMAT.format(new Date(item.occurredAt))}</time>
          {item.contextLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{item.contextLabel}</span>
            </>
          )}
        </span>
      </span>
    </>
  );

  const rowClass =
    "focus-ring group flex min-h-12 items-start gap-related rounded-[var(--radius-control)] px-related py-2 transition-colors hover:bg-accent/60 motion-reduce:transition-none";

  return (
    <li className="group/activity relative">
      {item.href ? (
        <Link
          href={item.href}
          onClick={() => {
            if (!item.read) mutate({ action: "mark-read", id: item.id });
            onClose();
          }}
          className={rowClass}
        >
          {content}
          <PlainIcon
            name="chevronRight"
            size={14}
            tone="current"
            className="mt-1 shrink-0 text-muted-foreground opacity-60"
          />
        </Link>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
      <div className="ml-10 mt-1 flex items-center gap-1 pb-1">
        {!item.read && (
          <button
            type="button"
            disabled={busy}
            onClick={() => mutate({ action: "mark-read", id: item.id })}
            className={cn(
              "focus-ring rounded-[var(--radius-control)] px-2 text-xs font-medium text-primary hover:bg-primary/8 disabled:opacity-50",
              mobile ? "min-h-11" : "h-7",
            )}
          >
            Mark read
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => mutate({ action: "dismiss", id: item.id })}
          className={cn(
            "focus-ring rounded-[var(--radius-control)] px-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50",
            mobile ? "min-h-11" : "h-7",
          )}
        >
          Dismiss
        </button>
      </div>
    </li>
  );
}

export function WorkspaceNotificationCenter({
  variant,
  onClose,
}: {
  variant: "desktop" | "mobile";
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const closeRef = useRef<HTMLButtonElement>(null);
  const { data, error, isPending, refetch } = useQuery(notificationQueryOptions);
  const mutation = useMutation({
    mutationFn: mutateNotification,
    onSuccess: (next) => queryClient.setQueryData(notificationKeys.all, next),
    onError: () =>
      toast.error("Could not update notifications", {
        description: "Your inbox is unchanged. Try again.",
      }),
  });

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  return (
    <section
      role={variant === "desktop" ? "dialog" : "region"}
      aria-modal={variant === "desktop" ? "false" : undefined}
      aria-labelledby="workspace-notifications-title"
      className={cn(
        "flex min-h-0 flex-col bg-popover text-popover-foreground",
        variant === "desktop"
          ? "max-h-[min(42rem,calc(100svh-var(--sidebar-inset)-16px))] w-[22rem] overflow-hidden rounded-[var(--radius-panel)] border border-border shadow-[var(--elev-pop)]"
          : "h-full",
      )}
    >
      <header className="flex shrink-0 items-start gap-grouped border-b border-border px-region py-grouped">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={variant === "mobile" ? "Back to workspace navigation" : "Close notifications"}
          className={cn(
            "focus-ring grid shrink-0 place-items-center rounded-[var(--radius-control)] text-muted-foreground hover:bg-accent hover:text-foreground",
            variant === "mobile" ? "size-11" : "size-8",
          )}
        >
          <PlainIcon name={variant === "mobile" ? "arrowLeft" : "close"} size={16} tone="current" />
        </button>
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 id="workspace-notifications-title" className="text-sm font-semibold text-foreground">
            Notifications
          </h2>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {data?.currentContext?.label ?? "Updates while you are here"}
          </p>
        </div>
      </header>

      <ScrollArea className="min-h-0 flex-1">
        <div className="p-related">
          {isPending ? (
            <div role="status" aria-label="Loading notifications" className="space-y-2 p-related">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="flex items-center gap-grouped py-related">
                  <Skeleton shape="circle" width={28} height={28} />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton width={item % 2 ? 128 : 156} height={12} />
                    <Skeleton width={96} height={10} />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-[var(--radius-panel)] border border-destructive/25 p-region"
            >
              <p className="text-sm font-medium text-foreground">Couldn’t load notifications</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Current attention items and recent activity are unavailable.
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="focus-ring mt-3 rounded-[var(--radius-control)] text-xs font-semibold text-primary hover:underline"
              >
                Try again
              </button>
            </div>
          ) : data ? (
            <>
              <div className="flex items-center justify-between gap-related px-related pb-1 pt-2">
                <h3 className="text-xs font-semibold text-foreground">Study attention</h3>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {data.attentionCount} current
                </span>
              </div>
              {data.attention.length ? (
                <ul aria-label="Current study attention">
                  {data.attention.map((item) => (
                    <AttentionRow key={item.key} item={item} onClose={onClose} />
                  ))}
                </ul>
              ) : (
                <p className="px-related py-grouped text-xs leading-5 text-muted-foreground">
                  Nothing needs attention right now.
                </p>
              )}

              <div className="my-region h-px bg-border" aria-hidden="true" />

              <div className="flex items-center justify-between gap-related px-related pb-1 pt-1">
                <h3 className="text-xs font-semibold text-foreground">Recent activity</h3>
                {data.unreadActivityCount > 0 && (
                  <button
                    type="button"
                    disabled={mutation.isPending}
                    onClick={() => mutation.mutate({ action: "mark-all-read" })}
                    className={cn(
                      "focus-ring rounded-[var(--radius-control)] px-related text-xs font-medium text-primary hover:bg-primary/8 disabled:opacity-50",
                      variant === "mobile" ? "min-h-11" : "h-7",
                    )}
                  >
                    Mark all read
                  </button>
                )}
              </div>
              {data.activity.length ? (
                <ul aria-label="Recent workspace activity">
                  {data.activity.map((item) => (
                    <ActivityRow
                      key={item.id}
                      item={item}
                      busy={mutation.isPending}
                      mobile={variant === "mobile"}
                      mutate={(input) => mutation.mutate(input)}
                      onClose={onClose}
                    />
                  ))}
                </ul>
              ) : (
                <p className="px-related py-grouped text-xs leading-5 text-muted-foreground">
                  Completed imports and other saved workspace updates will appear here for 90 days.
                </p>
              )}
            </>
          ) : null}
        </div>
        <div className="h-related" />
      </ScrollArea>
    </section>
  );
}
