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
 * The page already knows whether the deployment is *configured*; this answers
 * the different, live question: can we reach the bucket? It is a passive
 * indicator, not a gate — a disconnected bucket does not block browsing the
 * library that is already loaded, because hiding the files somebody can still
 * read would be a worse failure than the outage itself.
 *
 * Two densities, one state machine:
 *  - `compact` (the masthead) is the badge plus the round-trip reading;
 *  - `detail` (the ledger's foot) adds the server's own sentence, the time of
 *    the last check, and the re-check.
 *
 * It never says "something went wrong": each state names its own cause, so an
 * operator is sent to the right place. The message is the only live region; the
 * "checked at" clock changes on every poll and is deliberately not announced.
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

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

export function StorageStatusPill({
  enabled,
  detail = false,
  className,
}: {
  enabled: boolean;
  detail?: boolean;
  className?: string;
}) {
  const { status, checking, refresh } = useStorageStatus(enabled);

  const state: StorageConnectionState = !enabled
    ? "unconfigured"
    : checking && !status
      ? "checking"
      : (status?.state ?? "checking");
  const view = PRESENTATION[state];

  const latencyMs =
    state === "connected" && status?.latencyMs != null
      ? status.latencyMs
      : null;
  const checkedLabel = status?.checkedAt
    ? new Date(status.checkedAt).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : null;
  const message =
    status?.message ??
    (state === "checking"
      ? "Testing the connection to your storage bucket…"
      : "Waiting for the first check.");

  return (
    <span
      className={cn(
        "inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1",
        className,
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

      {detail ? (
        <>
          {/* The one live region: the state sentence, which changes only when
              the connection actually changes. */}
          <span
            role="status"
            className="min-w-0 text-[11.5px] leading-snug text-muted-foreground"
          >
            {message}
            {latencyMs !== null ? (
              <span className="text-muted-foreground/70">
                {" "}
                · {latencyMs} ms round trip
              </span>
            ) : null}
          </span>
          {checkedLabel ? (
            <span className="text-[11px] text-muted-foreground/70">
              checked {checkedLabel}
            </span>
          ) : null}
          <button
            type="button"
            onClick={refresh}
            disabled={checking}
            className={cn(
              "shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-60",
              FOCUS,
            )}
          >
            {checking ? "Checking…" : "Check again"}
          </button>
        </>
      ) : latencyMs !== null ? (
        <span className="text-[11.5px] tabular-nums text-muted-foreground">
          {latencyMs} ms
        </span>
      ) : null}
    </span>
  );
}
