"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { listAiRuns } from "@/features/ai/client/run-client";
import {
  forgetLocalRun,
  loadLocalRuns,
  type LocalRunDescriptor,
} from "@/features/ai/client/run-registry";
import { runFeatureLabel, type AiRunFeature, type AiRunStatus } from "@/features/ai/runs";

function statusLabel(status: AiRunStatus) {
  switch (status) {
    case "queued":
    case "running":
      return "In progress";
    case "completed":
      return "Ready";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "expired":
      return "Expired";
  }
}

/**
 * Small Resume run affordance for tool runs that outlived their component.
 * Local descriptors power same-device restore; the owner-scoped server list
 * adds active/recent runs started in another tab or after local storage was
 * cleared. Chat history stays device-local, so chat runs resume through the
 * transcript reattach path instead of this generic bar.
 */
export function RunResumeBar({
  skipFeature,
  onResume,
}: {
  /** Hide the mode currently displaying its own run surface. */
  skipFeature?: AiRunFeature;
  onResume: (run: LocalRunDescriptor) => void;
}) {
  const [runs, setRuns] = useState<LocalRunDescriptor[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const local = loadLocalRuns().filter((run) => run.feature !== "chat");
      if (!cancelled) setRuns(local);
      try {
        const server = await listAiRuns();
        if (cancelled) return;
        const merged = new Map(local.map((run) => [run.id, run]));
        for (const item of server) {
          if (item.feature === "chat" || merged.has(item.id)) continue;
          if (item.status !== "queued" && item.status !== "running") continue;
          merged.set(item.id, {
            id: item.id,
            feature: item.feature,
            status: item.status,
            ...(item.feature === "analyse" ? { window: "last-20" } : {}),
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          });
        }
        setRuns([...merged.values()].slice(0, 5));
      } catch {
        // The server list is additive; local descriptors still work.
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = runs
    .filter((run) => run.feature !== skipFeature && run.status !== "expired")
    .filter(
      (run) => run.feature === "analyse" || run.feature === "todos" || run.feature === "extract",
    )
    .slice(0, 3);
  if (!visible.length) return null;

  return (
    <div
      role="region"
      aria-label="Background runs"
      className="mb-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]"
    >
      <Icon name="rotateCcw" size={13} className="shrink-0" />
      <span className="mr-1 font-medium text-foreground">Background runs</span>
      {visible.map((run) => (
        <span key={run.id} className="inline-flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => onResume(run)}
          >
            Resume {runFeatureLabel(run.feature)}
            <span className="text-xs text-muted-foreground">{statusLabel(run.status)}</span>
          </Button>
          {run.status !== "running" && run.status !== "queued" ? (
            <button
              type="button"
              aria-label={`Dismiss ${runFeatureLabel(run.feature)} run`}
              className="rounded-sm p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/45"
              onClick={() => {
                forgetLocalRun(run.id);
                setRuns((current) => current.filter((item) => item.id !== run.id));
              }}
            >
              <Icon name="close" size={12} />
            </button>
          ) : null}
        </span>
      ))}
    </div>
  );
}
