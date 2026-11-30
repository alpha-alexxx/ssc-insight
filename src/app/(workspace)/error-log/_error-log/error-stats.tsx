"use client";

import { memo } from "react";
import { PlainIcon } from "@/components/icon";
import { cn } from "@/lib/utils";
import type { ErrorLogStats } from "@/lib/error-log-core";

/**
 * The summary strip — one divided `.metric-strip` following the dashboard's
 * own grammar (cells share rules rather than sitting as separate cards).
 */
export const ErrorStats = memo(function ErrorStats({
  stats,
}: {
  stats: ErrorLogStats | undefined;
}) {
  const cells = [
    {
      label: "All errors",
      value: stats?.total ?? 0,
      icon: "activity" as const,
      tone: "text-foreground",
    },
    {
      label: "Unresolved",
      value: stats?.unresolved ?? 0,
      icon: "warning" as const,
      tone: "text-destructive",
    },
    {
      label: "Resolved",
      value: stats?.resolved ?? 0,
      icon: "success" as const,
      tone: "text-success",
    },
    {
      label: "Server",
      value: stats?.byType.server ?? 0,
      icon: "layers" as const,
      tone: "text-foreground",
    },
    {
      label: "Client",
      value: stats?.byType.client ?? 0,
      icon: "dashboard" as const,
      tone: "text-foreground",
    },
  ];

  return (
    <dl className="metric-strip grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-[inset_0_0_0_1px_var(--border)] sm:grid-cols-3 lg:grid-cols-5">
      {cells.map((cell, index) => (
        <div
          key={cell.label}
          className={cn(
            "bg-card px-4 py-3.5",
            // Five metrics over two columns leaves an empty sixth slot that
            // would otherwise show as a slab of the container's rule colour.
            // The final cell absorbs it; from three columns up the count fits.
            index === cells.length - 1 && "col-span-2 sm:col-span-1",
          )}
        >
          <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            <PlainIcon name={cell.icon} size={12} className="text-muted-foreground" />
            {cell.label}
          </dt>
          <dd className={`mt-1 text-2xl font-semibold tabular-nums ${cell.tone}`}>
            {cell.value.toLocaleString("en-IN")}
          </dd>
        </div>
      ))}
    </dl>
  );
});

export default ErrorStats;