"use client";

import * as React from "react";
import { Badge, type BadgeTone } from "@/components/badge";
import { Icon, type IconName } from "@/components/icon";
import { cn } from "@/lib/utils";
import type { StorageConnectionState } from "@/lib/storage/status";
import { useStorageStatus } from "@/components/use-storage-status";

/**
 * "Is the storage backend working right now?"
 *
 * The page already knows whether the deployment is *configured*; this answers the
 * different, live question: can we reach the bucket? It is a passive strip, not
 * a gate — a disconnected bucket does not block browsing the library that is
 * already loaded, because hiding the files somebody can still read would be a
 * worse failure than the outage itself.
 *
 * Four states, each with the next action in the sentence:
 *  - connected    working, and how long the round trip took
 *  - checking     the very first probe (or a manual re-check) is in flight
 *  - credentials  the bucket answered and refused us → fix the key pair
 *  - unreachable  no answer at all → try again
 *
 * It never says "something went wrong": each state names its own cause, so an
 * operator is sent to the right place.
 */

const PRESENTATION: Record<
  StorageConnectionState,
  { tone: BadgeTone; label: string; icon: IconName }
> = {
  connected: { tone: "success", label: "Connected", icon: "cloud" },
  checking: { tone: "neutral", label: "Checking", icon: "hourglass" },
  credentials: { tone: "danger", label: "Credentials rejected", icon: "key" },
  unreachable: { tone: "warning", label: "Not responding", icon: "wifiOff" },
  unconfigured: { tone: "neutral", label: "Not configured", icon: "cloud" },
};

export function StorageStatusStrip({ enabled }: { enabled: boolean }) {
  // Polling only while the page is actually mounted and storage is configured:
  // an unconfigured deployment has nothing to probe, and the honest panel below
  // already explains why.
  const { status, checking, refresh } = useStorageStatus(enabled);
  const state: StorageConnectionState =
    !enabled
      ? "unconfigured"
      : checking && !status
        ? "checking"
        : (status?.state ?? "checking");
  const view = PRESENTATION[state];
  const detail =
    status?.message ??
    (state === "checking"
      ? "Testing the connection to your storage bucket…"
      : "Waiting for the first check.");

  return (
    <section
      aria-label="Storage connection"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-card px-3.5 py-2.5",
        "shadow-[inset_0_0_0_1px_var(--border)]",
      )}
    >
      <Badge
        tone={view.tone}
        size="sm"
        dot={state === "connected" ? "pulse" : true}
        icon={
          state === "checking" ? undefined : <Icon name={view.icon} size={11} />
        }
      >
        {view.label}
      </Badge>

      <p
        role="status"
        className="min-w-0 flex-1 text-[12px] leading-snug text-muted-foreground"
      >
        {detail}
        {state === "connected" && status?.latencyMs !== null && status ? (
          <span className="text-muted-foreground/70">
            {" "}
            · {status.latencyMs} ms round trip
          </span>
        ) : null}
      </p>

      <button
        type="button"
        onClick={refresh}
        disabled={checking}
        className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {checking ? "Checking…" : "Check again"}
      </button>
    </section>
  );
}
