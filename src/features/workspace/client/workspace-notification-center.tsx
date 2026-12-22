"use client";

import Link from "next/link";
import { PlainIcon } from "@/components/ui/icon";
import type { NotificationAttentionItem } from "@/features/workspace/notifications-types";
import { cn } from "@/components/ui/class-names";

export function WorkspaceNotificationAttention({
  items,
  onOpen,
}: {
  items: NotificationAttentionItem[];
  onOpen: () => void;
}) {
  if (!items.length) return null;

  return (
    <section aria-label="Study attention" className="pb-2">
      <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2">
        <h2 className="text-xs font-semibold text-foreground">Study attention</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{items.length} current</span>
      </div>
      <ul aria-label="Current study attention">
        {items.map((item) => {
          const icon =
            item.kind === "overdue"
              ? "warning"
              : item.kind === "due-today"
                ? "todayPlan"
                : "target";
          const tone = item.kind === "overdue" ? "text-warning" : "text-primary";
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                onClick={onOpen}
                className="focus-ring group flex min-h-12 items-start gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-accent/60 motion-reduce:transition-none"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-7 shrink-0 place-items-center rounded-[var(--radius-control)]",
                    tone,
                  )}
                >
                  <PlainIcon name={icon} size={14} tone="current" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium leading-5 text-foreground">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                    {item.detail}
                  </span>
                </span>
                {item.contextLabel ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {item.contextLabel}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
