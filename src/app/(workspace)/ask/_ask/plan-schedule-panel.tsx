"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { TaskProgress } from "@/components/ui/task-progress";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { api, apiAgentStream } from "@/platform/http/browser-api-client";
import { planCreateInput, type PlanCreateInput } from "@/features/plans/contracts";
import type { MockContextSelection } from "@/features/ai/client-types";
import type { PlanScheduleDraft } from "@/features/ai/plan-schedule";
import { PLAN_KINDS, planSubjects, type PlanKind } from "@/features/plans/domain";

export type PlanScheduleRun = {
  id: string;
  prompt: string;
  startDate: string;
  endDate: string;
  mockContext: MockContextSelection;
  signal: AbortSignal;
};

export type PlanScheduleResponse = {
  draft: PlanScheduleDraft;
  context: {
    mockSelection: MockContextSelection;
    mockCount: number;
    scheduleCount: number;
    taskCount: number;
  };
};

function initialInput(draft: PlanScheduleDraft): PlanCreateInput {
  return planCreateInput.parse({ title: draft.title, notes: draft.notes, items: draft.items });
}

export type PlanScheduleBackgroundResult =
  { kind: "result"; value: PlanScheduleResponse } | { kind: "error"; message: string };

export function PlanSchedulePanel({
  configured,
  run,
  resuming = false,
  backgroundResult,
  backgroundError,
  onBackgroundResult,
  onBusyChange,
  onDirtyChange,
  onApplied,
}: {
  configured: boolean;
  run: PlanScheduleRun | null;
  resuming?: boolean;
  backgroundResult?: PlanScheduleResponse | null;
  backgroundError?: string | null;
  onBackgroundResult: (id: string, result: PlanScheduleBackgroundResult) => void;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
  onApplied: (count: number, title: string) => void;
}) {
  const [draft, setDraft] = React.useState<PlanCreateInput | null>(null);
  const [context, setContext] = React.useState<PlanScheduleResponse["context"] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [startedAt, setStartedAt] = React.useState<number | null>(null);
  const [reasoning, setReasoning] = React.useState("");
  const [error, setError] = React.useState("");
  const lastRun = React.useRef<string | null>(null);
  const seenBackgroundResult = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!run) return;
    if (backgroundResult && seenBackgroundResult.current !== run.id) {
      lastRun.current = run.id;
      seenBackgroundResult.current = run.id;
      setBusy(false);
      setContext(backgroundResult.context);
      setDraft(initialInput(backgroundResult.draft));
      setError("");
      onDirtyChange(true);
      onBusyChange(false);
      return;
    }
    if (backgroundError && seenBackgroundResult.current !== run.id) {
      lastRun.current = run.id;
      seenBackgroundResult.current = run.id;
      setBusy(false);
      setError(backgroundError);
      onBusyChange(false);
      return;
    }
    if (resuming && run.id !== lastRun.current) {
      lastRun.current = run.id;
      setBusy(true);
      setStartedAt(Date.now());
      onBusyChange(true);
      return;
    }
    if (run.id === lastRun.current) return;

    lastRun.current = run.id;
    setDraft(null);
    setContext(null);
    setReasoning("");
    setError("");
    setBusy(true);
    onBusyChange(true);
    onDirtyChange(false);
    setStartedAt(Date.now());
    void apiAgentStream<PlanScheduleResponse>(
      "/api/ai/plan-schedule",
      {
        method: "POST",
        body: JSON.stringify({
          prompt: run.prompt,
          startDate: run.startDate,
          endDate: run.endDate,
          mockContext: run.mockContext,
        }),
        signal: run.signal,
      },
      { onReasoning: (text) => setReasoning((current) => current + text) },
    )
      .then((result) => {
        if (run.signal.aborted) return;
        setContext(result.context);
        setDraft(initialInput(result.draft));
        onDirtyChange(true);
        onBackgroundResult(run.id, { kind: "result", value: result });
      })
      .catch((cause) => {
        if (!run.signal.aborted) {
          const message =
            cause instanceof Error ? cause.message : "The schedule draft could not be created.";
          setError(message);
          onBackgroundResult(run.id, { kind: "error", message });
        }
      })
      .finally(() => {
        setBusy(false);
        onBusyChange(false);
      });
  }, [
    run,
    resuming,
    backgroundResult,
    backgroundError,
    onBackgroundResult,
    onBusyChange,
    onDirtyChange,
  ]);

  const updateDraft = (next: PlanCreateInput) => {
    setDraft(next);
    onDirtyChange(true);
    if (run && context) {
      onBackgroundResult(run.id, {
        kind: "result",
        value: {
          draft: {
            id: run.id,
            title: next.title,
            notes: next.notes ?? null,
            items: next.items.map((item) => ({
              date: item.date,
              startMinute: item.startMinute ?? null,
              durationMinutes: item.durationMinutes ?? null,
              title: item.title,
              kind: item.kind,
              subject: item.subject ?? null,
              notes: item.notes ?? null,
            })),
          },
          context,
        },
      });
    }
  };

  const applyDraft = async () => {
    if (!draft || busy || saving) return;
    setSaving(true);
    try {
      const validated = planCreateInput.parse(draft);
      await api<{ id: string }>("/api/plans", {
        method: "POST",
        body: JSON.stringify(validated),
      });
      onDirtyChange(false);
      onApplied(validated.items.length, validated.title);
      setDraft(null);
      setContext(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The schedule could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  if (!configured)
    return (
      <p className="text-sm text-muted-foreground">
        Add an AI provider in Settings to draft a custom schedule.
      </p>
    );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {busy ? (
        <>
          <TaskProgress
            title="Drafting a custom schedule"
            status="running"
            phases={["Preparing schedule draft"]}
            phase={0}
            startedAt={startedAt ?? undefined}
          />
          <ThinkingTrace
            variant="reasoning"
            status="running"
            startedAt={startedAt ?? undefined}
            steps={reasoning
              .split(/(?<=[.!?])\s+/)
              .filter(Boolean)
              .map((label) => ({ label }))}
          />
        </>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {context && draft ? (
        <p className="text-sm text-muted-foreground">
          Context used:{" "}
          {context.mockSelection === "off"
            ? "no mock data"
            : context.mockSelection === "summary"
              ? "mock summary"
              : `${context.mockCount} recent mocks`}
          , {context.scheduleCount} relevant schedule{context.scheduleCount === 1 ? "" : "s"}, and{" "}
          {context.taskCount} relevant task{context.taskCount === 1 ? "" : "s"}. Review every row
          before saving.
        </p>
      ) : null}
      {draft ? (
        <div className="flex min-w-0 flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
            Schedule title
            <Input
              value={draft.title}
              maxLength={120}
              onChange={(event) => updateDraft({ ...draft, title: event.target.value })}
            />
          </label>
          <div className="flex flex-col gap-2">
            {draft.items.map((item, index) => (
              <article
                key={`${item.date}-${index}`}
                className="flex min-w-0 flex-col gap-2 rounded-lg border border-border/70 bg-background p-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Input
                    aria-label={`Schedule item ${index + 1} title`}
                    value={item.title}
                    maxLength={200}
                    onChange={(event) =>
                      updateDraft({
                        ...draft,
                        items: draft.items.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, title: event.target.value } : row,
                        ),
                      })
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove schedule item ${index + 1}`}
                    onClick={() =>
                      updateDraft({
                        ...draft,
                        items: draft.items.filter((_, rowIndex) => rowIndex !== index),
                      })
                    }
                    icon={<Icon name="trash" size={15} />}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input
                    aria-label={`Schedule item ${index + 1} date`}
                    type="date"
                    value={item.date}
                    onChange={(event) =>
                      updateDraft({
                        ...draft,
                        items: draft.items.map((row, rowIndex) =>
                          rowIndex === index ? { ...row, date: event.target.value } : row,
                        ),
                      })
                    }
                  />
                  <select
                    aria-label={`Schedule item ${index + 1} type`}
                    value={item.kind}
                    onChange={(event) =>
                      updateDraft({
                        ...draft,
                        items: draft.items.map((row, rowIndex) =>
                          rowIndex === index
                            ? { ...row, kind: event.target.value as PlanKind }
                            : row,
                        ),
                      })
                    }
                    className="min-h-10 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                  >
                    {PLAN_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {kind}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`Schedule item ${index + 1} subject`}
                    value={item.subject ?? ""}
                    onChange={(event) =>
                      updateDraft({
                        ...draft,
                        items: draft.items.map((row, rowIndex) =>
                          rowIndex === index
                            ? {
                                ...row,
                                subject: event.target.value
                                  ? (event.target.value as (typeof planSubjects)[number])
                                  : null,
                              }
                            : row,
                        ),
                      })
                    }
                    className="min-h-10 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                  >
                    <option value="">No subject</option>
                    {planSubjects.map((subject) => (
                      <option key={subject} value={subject}>
                        {subject}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={draft.items.length >= 300}
              onClick={() =>
                updateDraft({
                  ...draft,
                  items: [
                    ...draft.items,
                    {
                      date: run?.startDate ?? "",
                      title: "New study block",
                      kind: "practice",
                      subject: null,
                      startMinute: null,
                      durationMinutes: null,
                      notes: null,
                    },
                  ],
                })
              }
            >
              Add row
            </Button>
            <Button
              type="button"
              onClick={() => void applyDraft()}
              disabled={busy || saving || draft.items.length === 0}
            >
              {saving ? "Saving schedule…" : "Apply reviewed schedule"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
