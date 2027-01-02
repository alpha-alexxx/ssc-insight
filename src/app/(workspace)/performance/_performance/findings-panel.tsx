"use client";
import * as React from "react";
import { Panel } from "./panel";
import { PlainIcon } from "@/components/ui/icon";
import { useAiWorkspace } from "@/features/ai/client/use-ai-workspace";
import { api, ApiError } from "@/platform/http/browser-api-client";
import type { DashboardScope, Filters } from "@/features/attempts/domain";
import type { Finding } from "@/platform/performance-metrics";

/**
 * The findings panel: what the numbers say, in the app's own voice.
 *
 * `findings()` returns measurements, never sentences. Wording lives here so
 * DESIGN.md's voice rules govern it in one place, and so every rendered
 * sentence interpolates a figure the charts beside it also use — a claim that
 * cannot be traced to a number never reaches the page.
 *
 * A finding is labelled "Observation": these are measured, not advice, and —
 * until asked — not AI output. Each row carries an opt-in Insight action that
 * asks the optional AI coach to expand that one measurement. The AI's text is
 * its own labelled block, never spliced into the measured sentence, and the
 * measured rows stay untouched when the coach is off or fails: AI fails
 * closed without breaking the tracker.
 */

const TONE_TEXT: Record<Finding["tone"], string> = {
  positive: "text-success",
  warning: "text-warning",
  neutral: "text-muted-foreground",
};

const TONE_ICON: Record<Finding["tone"], "success" | "warning" | "info"> = {
  positive: "success",
  warning: "warning",
  neutral: "info",
};

const points = (value: number) => `${Math.abs(value).toFixed(1)} pts`;

function sentence(finding: Finding): string {
  switch (finding.id) {
    case "subject-spread":
      return `${finding.strongest.label} (${finding.strongest.percentage.toFixed(1)}%) leads ${finding.weakest.label} (${finding.weakest.percentage.toFixed(1)}%) by ${points(finding.gapPoints)}.`;
    case "accuracy-move":
      return finding.movePoints >= 0
        ? `Mean accuracy rose ${points(finding.movePoints)} across the ${finding.resultsCompared} results in view.`
        : `Mean accuracy fell ${points(finding.movePoints)} across the ${finding.resultsCompared} results in view.`;
    case "target-gap":
      return finding.gapPoints >= 0
        ? `The latest result is ${points(finding.gapPoints)} above the ${finding.targetPercentage.toFixed(1)}% target.`
        : `The latest result is ${points(finding.gapPoints)} below the ${finding.targetPercentage.toFixed(1)}% target.`;
    case "unattempted-share":
      return `${finding.unattempted} of ${finding.questions} questions in view were left blank (${finding.sharePercentage.toFixed(0)}%).`;
  }
}

type RowInsight =
  | { status: "loading" }
  | { status: "ready"; text: string; open: boolean }
  | { status: "error"; message: string };

export function FindingsPanel({
  findings,
  scope,
  filters,
  className,
}: {
  findings: Finding[];
  /** The view the figures were projected for — echoed to the coach so the
   * insight expands the exact numbers on screen. */
  scope: DashboardScope;
  filters: Filters;
  className?: string;
}) {
  const ai = useAiWorkspace();
  const aiReady = Boolean(ai.aiStatus?.enabled);
  const [rows, setRows] = React.useState<Record<string, RowInsight>>({});

  // A scope or filter change recomputes the findings' figures; an insight
  // written for the old numbers must not survive them.
  const signature = JSON.stringify(findings);
  React.useEffect(() => {
    setRows({});
  }, [signature]);

  const expand = React.useCallback(
    async (finding: Finding, forceRefresh = false) => {
      const existing = rows[finding.id];
      if (!forceRefresh && existing?.status === "loading") return;
      if (!forceRefresh && existing?.status === "ready") {
        setRows((prev) => ({
          ...prev,
          [finding.id]: { ...existing, open: !existing.open },
        }));
        return;
      }
      setRows((prev) => ({ ...prev, [finding.id]: { status: "loading" } }));
      try {
        const data = await api<{ finding: { id: string; text: string } }>("/api/ai/coach", {
          method: "POST",
          body: JSON.stringify({
            findingId: finding.id,
            scope,
            filters: {
              platform: filters.platform ?? "all",
              subject: filters.subject,
              tier: filters.tier,
              from: filters.from ?? "",
              to: filters.to ?? "",
              search: filters.search,
            },
          }),
        });
        setRows((prev) => ({
          ...prev,
          [finding.id]: { status: "ready", text: data.finding.text, open: true },
        }));
      } catch (error) {
        setRows((prev) => ({
          ...prev,
          [finding.id]: {
            status: "error",
            message:
              error instanceof ApiError ? error.message : "The coach didn't answer. Try again.",
          },
        }));
      }
    },
    [rows, scope, filters],
  );

  if (!findings.length) return null;
  return (
    <Panel
      icon="activity"
      title="What the numbers say"
      description="Measured from the results in view — observations, not advice."
      action={
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Observation
        </span>
      }
      className={className}
    >
      <ul className="-mx-4 divide-y divide-border border-t border-border sm:-mx-5">
        {findings.map((finding) => {
          const insight = rows[finding.id];
          const isLoading = insight?.status === "loading";
          const isExpanded = insight?.status === "ready" && insight.open;
          return (
            <li
              key={finding.id}
              aria-busy={isLoading}
              className="flex flex-wrap items-start gap-x-2.5 gap-y-2 px-4 py-2.5 sm:flex-nowrap sm:px-5"
            >
              <PlainIcon
                name={TONE_ICON[finding.tone]}
                size={13}
                className={`mt-1 shrink-0 ${TONE_TEXT[finding.tone]}`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs leading-relaxed text-foreground">{sentence(finding)}</p>
                {isExpanded ? (
                  <div className="mt-2 rounded-xl bg-accent/50 px-3 py-2.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_18%,transparent)]">
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-primary">
                      <PlainIcon name="sparkles" size={11} />
                      AI insight
                    </div>
                    <p className="text-xs leading-relaxed text-foreground">{insight.text}</p>
                  </div>
                ) : null}
                {insight?.status === "error" ? (
                  <p className="mt-1.5 text-xs text-destructive">
                    {insight.message}{" "}
                    <button
                      type="button"
                      onClick={() => void expand(finding, true)}
                      className="cursor-pointer font-medium underline decoration-border underline-offset-2 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Retry
                    </button>
                  </p>
                ) : null}
              </div>
              {aiReady ? (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => void expand(finding)}
                  aria-expanded={isExpanded}
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 self-center rounded-full px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:px-3"
                >
                  <PlainIcon
                    name="sparkles"
                    size={11}
                    className={isLoading ? "animate-pulse motion-reduce:animate-none" : ""}
                  />
                  {isLoading ? "Loading…" : isExpanded ? "Hide insight" : "Insight"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
