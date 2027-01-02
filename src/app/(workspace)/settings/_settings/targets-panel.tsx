"use client";

import { useCallback, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Reveal, RevealItem } from "./_lib/motion-presets";
import { PanelCard } from "./_lib/panel";
import { targetsSchema } from "@/features/settings/contracts";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import { Tabs } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast-stack";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import {
  examsKeys,
  patchTargetsRequest,
  type EffectiveTargetDto,
  type ExamsResponse,
  type TargetEditInput,
} from "@/features/exams/queries";
import { formatNumber as n } from "@/features/attempts/domain";
import { cn } from "@/components/ui/class-names";
import { usePanelDraft } from "@/features/settings/client/settings-guard";

type FieldKind = "tier" | "default" | "pct";

/**
 * A form field per editable row. The form reads commas, dots and brackets in a
 * field name as a path into nested objects, and a structure signature holds all
 * three, so the id is encoded to stay one flat key.
 */
function fieldName(kind: FieldKind, id: string): string {
  return `${kind}:${encodeURIComponent(id).replaceAll(".", "%2E")}`;
}

function fieldId(field: string, kind: FieldKind): string {
  return decodeURIComponent(field.slice(kind.length + 1));
}

const TAB_FOR: Record<FieldKind, string> = {
  tier: "tiers",
  default: "defaults",
  pct: "percentile",
};

/** What the server holds for every row, as the form writes it. */
function savedValues(exams: ExamsResponse): Record<string, string> {
  const text = (value: number | null | undefined) => (value == null ? "" : String(value));
  const map: Record<string, string> = {};
  for (const key of exams.enabledTiers) {
    const target = exams.resolvedTargets[key];
    if (target) map[fieldName("tier", key)] = text(target.marks);
  }
  for (const [signature, peers] of Object.entries(exams.targetPeers)) {
    const target = targetForSignature(exams, peers);
    if (target) map[fieldName("default", signature)] = text(target.marks);
  }
  for (const exam of [...exams.builtIn, ...exams.customExams]) {
    map[fieldName("pct", exam.id)] = text(exams.percentiles[exam.id]);
  }
  return map;
}

/**
 * Targets — three INDEPENDENT systems, kept visibly distinct:
 *
 *  1. A percentile goal per exam. Never computed, never converted from marks,
 *     never a selection probability.
 *  2. A marks target per tier, which may be inherited from a structure
 *     default (shared only with tiers of the identical paper).
 *  3. Per-tier overrides, which reset back to the inherited default.
 *
 * Every field is the tier's own maximum, delivered by the server with the
 * resolved target — so the editor can never disagree with the chart. All
 * editable rows live in one react-hook-form form: the sticky save bar
 * batches every dirty row into one PATCH, while each row keeps an
 * instant single-row save and the inherit/clear actions.
 */
export function TargetsPanel({ busy }: { busy: boolean }) {
  const scope = useExamScope();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("tiers");

  const exams = scope.exams;
  const enabledTierKeys = useMemo(() => exams?.enabledTiers ?? [], [exams]);

  // Each field's ceiling comes from the server-resolved target, so the
  // schema can never accept a value above its own paper.
  const maxima = useMemo(() => {
    const map: Record<string, number> = {};
    if (!exams) return map;
    for (const [key, target] of Object.entries(exams.resolvedTargets)) {
      map[fieldName("tier", key)] = target.maxScore;
    }
    for (const [signature, peers] of Object.entries(exams.targetPeers)) {
      const target = targetForSignature(exams, peers);
      if (target) map[fieldName("default", signature)] = target.maxScore;
    }
    return map;
  }, [exams]);

  const values = useMemo(() => (exams ? savedValues(exams) : {}), [exams]);

  const schema = useMemo(() => targetsSchema(maxima), [maxima]);
  const form = useForm<Record<string, string>>({
    resolver: zodResolver(schema),
    defaultValues: values,
    values,
    // Saving one row refreshes `values` for all of them. Edits waiting in the
    // other rows must survive that, and must keep counting as unsaved.
    resetOptions: { keepDirtyValues: true, keepDirty: true },
    mode: "onChange",
  });
  const { control, handleSubmit, formState } = form;

  const resetDraft = useCallback(
    () => form.reset(values, { keepDirtyValues: false, keepDirty: false }),
    [form, values],
  );

  const commit = useCallback(
    async (edits: TargetEditInput[], fields: string[], message: string) => {
      setPending(true);
      setError("");
      try {
        const fresh = await patchTargetsRequest(edits);
        // Only the rows just written take the server's value and stop being dirty.
        const saved = savedValues(fresh);
        for (const field of fields) form.resetField(field, { defaultValue: saved[field] ?? "" });
        queryClient.setQueryData<ExamsResponse>(examsKeys.current(), fresh);
        // The dashboard draws the target, so its payload is now stale.
        await queryClient.invalidateQueries({ queryKey: ["analytics"] });
        toast.success(message);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save the target");
      } finally {
        setPending(false);
      }
    },
    [form, queryClient],
  );

  /** One row's instant save (the row's own button). */
  const commitField = useCallback(
    (field: string, build: (value: string) => TargetEditInput, message: string) => {
      void form.trigger(field).then((valid) => {
        if (!valid) return;
        void commit([build(form.getValues(field) ?? "")], [field], message);
      });
    },
    [commit, form],
  );

  /** The sticky bar's save: every dirty row becomes one edit, batched. */
  const save = useCallback(
    () =>
      handleSubmit(
        async (allValues) => {
          const edits: TargetEditInput[] = [];
          const fields = Object.keys(formState.dirtyFields).filter(
            (field) => formState.dirtyFields[field],
          );
          for (const field of fields) {
            const value = (allValues[field] ?? "").trim();
            const number = value === "" ? null : Number(value);
            if (field.startsWith("tier:")) {
              edits.push({ kind: "override", tierKey: fieldId(field, "tier"), marks: number });
            } else if (field.startsWith("default:")) {
              edits.push({ kind: "default", signature: fieldId(field, "default"), marks: number });
            } else if (field.startsWith("pct:")) {
              edits.push({ kind: "percentile", examId: fieldId(field, "pct"), percentile: number });
            }
          }
          if (edits.length > 0) await commit(edits, fields, "Targets saved");
        },
        (errors) => {
          // The row at fault may sit in another tab, where its message is hidden.
          const kind = Object.keys(errors)[0]?.split(":")[0] as FieldKind | undefined;
          if (kind) setTab(TAB_FOR[kind]);
          setError("Nothing was saved. Fix the highlighted target first.");
        },
      )(),
    [commit, formState.dirtyFields, handleSubmit],
  );

  usePanelDraft("targets", {
    isDirty: formState.isDirty,
    reset: resetDraft,
    save,
  });

  if (!exams) {
    return (
      <PanelCard>
        <div role="status" aria-label="Loading targets">
          <div className="h-24 animate-pulse rounded-[var(--radius-panel)] bg-muted" />
        </div>
      </PanelCard>
    );
  }

  const activeExam = exams.builtIn.find((e) => e.id === exams.activeExamId);
  const activeCustom = exams.customExams.find((e) => e.id === exams.activeExamId);

  return (
    <div className="flex flex-col gap-4">
      <PanelCard>
        <Tabs
          label="Target type"
          value={tab}
          onValueChange={setTab}
          items={[
            {
              value: "tiers",
              label: "Per tier",
              content: (
                <>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    Each tier has its own maximum. A tier shows where its number came from, and can
                    be reset to the shared default.
                  </p>
                  {enabledTierKeys.length === 0 ? (
                    <p className="mt-3 rounded-[var(--radius-panel)] bg-muted p-3 text-xs leading-relaxed text-muted-foreground">
                      No tiers are enabled yet. Enable one under Exams &amp; tiers to set a target.
                    </p>
                  ) : (
                    <Reveal>
                      <ul className="mt-3 divide-y divide-border">
                        {enabledTierKeys.map((key) => {
                          const target = exams.resolvedTargets[key];
                          if (!target) return null;
                          const field = fieldName("tier", key);
                          return (
                            <RevealItem key={key}>
                              <Controller
                                control={control}
                                name={field}
                                render={({ field: bound, fieldState }) => (
                                  <TierTargetRow
                                    target={target}
                                    label={tierLabel(exams, key)}
                                    value={bound.value}
                                    pending={pending || busy}
                                    invalid={!!fieldState.error}
                                    error={fieldState.error?.message}
                                    onChange={bound.onChange}
                                    onSave={() =>
                                      commitField(
                                        field,
                                        (value) => ({
                                          kind: "override",
                                          tierKey: key,
                                          marks: value.trim() === "" ? null : Number(value),
                                        }),
                                        "Target saved",
                                      )
                                    }
                                    onInherit={() =>
                                      void commit(
                                        [{ kind: "inherit", tierKey: key }],
                                        [field],
                                        "Target reset to the structure default",
                                      )
                                    }
                                  />
                                )}
                              />
                            </RevealItem>
                          );
                        })}
                      </ul>
                    </Reveal>
                  )}
                </>
              ),
            },
            {
              value: "defaults",
              label: "Structure defaults",
              content: (
                <>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    A default applies to every tier with the identical paper (same subjects, counts
                    and marking). It can never cross a different maximum.
                  </p>
                  <Reveal>
                    <ul className="mt-3 divide-y divide-border">
                      {Object.entries(exams.targetPeers).map(([signature, peers]) => {
                        const field = fieldName("default", signature);
                        return (
                          <RevealItem key={signature}>
                            <Controller
                              control={control}
                              name={field}
                              render={({ field: bound, fieldState }) => (
                                <DefaultRow
                                  signature={signature}
                                  peers={peers}
                                  target={targetForSignature(exams, peers)}
                                  labelFor={(key) => tierLabel(exams, key)}
                                  value={bound.value}
                                  pending={pending || busy}
                                  invalid={!!fieldState.error}
                                  error={fieldState.error?.message}
                                  onChange={bound.onChange}
                                  onSave={() =>
                                    commitField(
                                      field,
                                      (value) => ({
                                        kind: "default",
                                        signature,
                                        marks: value.trim() === "" ? null : Number(value),
                                      }),
                                      "Default saved",
                                    )
                                  }
                                  onClear={() =>
                                    void commit(
                                      [{ kind: "default", signature, marks: null }],
                                      [field],
                                      "Default removed",
                                    )
                                  }
                                />
                              )}
                            />
                          </RevealItem>
                        );
                      })}
                    </ul>
                  </Reveal>
                </>
              ),
            },
            {
              value: "percentile",
              label: "Percentile goal",
              content: (
                <>
                  <PercentileExplainer />
                  <Reveal>
                    <ul className="mt-3 divide-y divide-border">
                      {[
                        ...exams.builtIn.map((e) => ({
                          id: e.id,
                          name: e.name,
                          enabled: exams.enabledTiers.some((k) => k.startsWith(`${e.id}:`)),
                        })),
                        ...exams.customExams.map((e) => ({
                          id: e.id,
                          name: e.name,
                          enabled: exams.enabledTiers.some((k) => k.startsWith(`${e.id}:`)),
                        })),
                      ].map((exam) => {
                        const field = fieldName("pct", exam.id);
                        return (
                          <RevealItem key={exam.id}>
                            <Controller
                              control={control}
                              name={field}
                              render={({ field: bound, fieldState }) => (
                                <PercentileRow
                                  name={exam.name}
                                  enabled={exam.enabled}
                                  value={bound.value}
                                  pending={pending || busy}
                                  invalid={!!fieldState.error}
                                  error={fieldState.error?.message}
                                  onChange={bound.onChange}
                                  onSave={() =>
                                    commitField(
                                      field,
                                      (value) => ({
                                        kind: "percentile",
                                        examId: exam.id,
                                        percentile: value.trim() === "" ? null : Number(value),
                                      }),
                                      "Percentile goal saved",
                                    )
                                  }
                                />
                              )}
                            />
                          </RevealItem>
                        );
                      })}
                    </ul>
                  </Reveal>
                </>
              ),
            },
          ]}
        />

        {error && (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {error}
          </p>
        )}
      </PanelCard>

      {/* What the dashboard is drawing now. Editing happens in the rows above. */}
      <ActiveTargetCard
        examName={activeExam?.name ?? activeCustom?.name ?? "this exam"}
        target={scope.activeTarget}
      />
    </div>
  );
}

function tierLabel(exams: ExamsResponse, key: string): string {
  const sep = key.indexOf(":");
  const examId = key.slice(0, sep);
  const tierId = key.slice(sep + 1);
  const name =
    exams.builtIn.find((e) => e.id === examId)?.name ??
    exams.customExams.find((e) => e.id === examId)?.name ??
    examId;
  const label =
    exams.builtIn.find((e) => e.id === examId)?.tiers.find((t) => t.id === tierId)?.label ??
    exams.customExams.find((e) => e.id === examId)?.tiers.find((t) => t.id === tierId)?.label ??
    tierId;
  return `${name} · ${label}`;
}

/** The shared structure a set of peer tiers describes. */
function targetForSignature(exams: ExamsResponse, peers: string[]): EffectiveTargetDto | null {
  return peers.map((key) => exams.resolvedTargets[key]).find(Boolean) ?? null;
}

function sourceLabel(target: EffectiveTargetDto): string {
  if (target.source === "override") return "Your target";
  if (target.source === "tier-default") return "Inherited default";
  return "No target";
}

function TierTargetRow({
  target,
  label,
  value,
  pending,
  invalid,
  error,
  onChange,
  onSave,
  onInherit,
}: {
  target: EffectiveTargetDto;
  label: string;
  value: string;
  pending: boolean;
  invalid?: boolean;
  error?: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onInherit: () => void;
}) {
  return (
    <li className="py-3 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-[13px] text-muted-foreground">
          <span
            className={cn(
              target.source === "override" && "text-foreground",
              target.source === "none" && "text-muted-foreground",
            )}
          >
            {sourceLabel(target)}
          </span>
          {" · out of "}
          {target.maxScore}
        </p>
      </div>
      {target.outOfRange && (
        <p className="mt-1 text-[13px] leading-relaxed text-warning">
          Your saved {n(target.marks)} is above this paper&apos;s current maximum of{" "}
          {target.maxScore}. The paper changed after you set it — adjust it or reset to the default.
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Input
          type="number"
          inputMode="decimal"
          className="max-w-32"
          inputClassName="appearance-none"
          label="Target marks"
          min={0}
          max={target.maxScore}
          step="0.01"
          placeholder={`up to ${target.maxScore}`}
          value={value}
          disabled={pending}
          error={invalid && error ? error : undefined}
          aria-label={`Target marks for ${label}`}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button size="sm" variant="outline" disabled={pending || invalid} onClick={onSave}>
          Save
        </Button>
        {target.source !== "none" && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={onInherit}
            icon={<PlainIcon name="refresh" size={13} />}
            title="Remove this tier's own target and use the structure default"
          >
            Use default
          </Button>
        )}
      </div>
      {target.marks != null && target.maxScore > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <Progress
            value={(target.marks / target.maxScore) * 100}
            label={`${label} target`}
            className="max-w-56"
          />
          <span className="text-[13px] tabular-nums text-muted-foreground">
            {n((target.marks / target.maxScore) * 100)}% of the paper
          </span>
        </div>
      )}
    </li>
  );
}

function DefaultRow({
  signature,
  peers,
  target,
  labelFor,
  value,
  pending,
  invalid,
  error,
  onChange,
  onSave,
  onClear,
}: {
  signature: string;
  peers: string[];
  target: EffectiveTargetDto | null;
  labelFor: (key: string) => string;
  value: string;
  pending: boolean;
  invalid?: boolean;
  error?: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onClear: () => void;
}) {
  const maxScore = target?.maxScore ?? 0;
  return (
    <li className="py-3 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-medium text-foreground">{describeSignature(signature)}</p>
        <p className="text-[13px] text-muted-foreground">
          Applies to {peers.length} tier{peers.length === 1 ? "" : "s"} · out of {maxScore}
        </p>
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        {peers.map((key) => (
          <li key={key}>{labelFor(key)}</li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Input
          type="number"
          inputMode="decimal"
          className="max-w-32"
          inputClassName="appearance-none"
          label="Default target marks"
          min={0}
          max={maxScore}
          step="0.01"
          placeholder={`up to ${maxScore}`}
          value={value}
          disabled={pending}
          error={invalid && error ? error : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button size="sm" variant="outline" disabled={pending || invalid} onClick={onSave}>
          Save default
        </Button>
        {target?.source === "tier-default" && (
          <Button size="sm" variant="ghost" disabled={pending} onClick={onClear}>
            Remove default
          </Button>
        )}
      </div>
    </li>
  );
}

/** "4 parts · 25 Q each · +2/−0.5" from the signature's own encoding. */
function describeSignature(signature: string): string {
  const merit = signature.match(/m:([^|]*)/)?.[1] ?? "";
  const marking = signature.match(/mk:([^|]*)/)?.[1] ?? "";
  const parts = merit ? merit.split(",").length : 0;
  const questions = merit
    ? merit.split(",").reduce((sum, entry) => sum + Number(entry.replace(/^[a-z]+/, "") || 0), 0)
    : 0;
  const [correct, incorrect] = marking.split("/");
  return `${parts} parts · ${questions} Q · +${correct}/${incorrect === "0" ? "no negative" : `−${incorrect}`}`;
}

function PercentileRow({
  name,
  enabled,
  value,
  pending,
  invalid,
  error,
  onChange,
  onSave,
}: {
  name: string;
  enabled: boolean;
  value: string;
  pending: boolean;
  invalid?: boolean;
  error?: string;
  onChange: (value: string) => void;
  onSave: () => void;
}) {
  const numeric = value.trim() === "" ? 0 : Number(value);
  return (
    <li className="py-3 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-medium text-foreground">
          {name}
          {!enabled && (
            <span className="ml-2 text-xs uppercase tracking-wide text-muted-foreground">
              not enabled
            </span>
          )}
        </p>
        <p className="text-[13px] text-muted-foreground">Goal percentile</p>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Slider
          value={[Math.min(100, Math.max(0, Number.isFinite(numeric) ? numeric : 0))]}
          min={0}
          max={100}
          step={1}
          disabled={pending}
          label={`${name} goal percentile`}
          onValueChange={([next]) => onChange(String(next))}
          className="max-w-56"
        />
        <Input
          type="number"
          inputMode="numeric"
          className="max-w-20"
          inputClassName="appearance-none"
          min={0}
          max={100}
          step="1"
          placeholder="e.g. 95"
          value={value}
          disabled={pending}
          error={invalid && error ? error : undefined}
          aria-label={`${name} goal percentile value`}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button size="sm" variant="outline" disabled={pending || invalid} onClick={onSave}>
          Save
        </Button>
      </div>
    </li>
  );
}

function PercentileExplainer() {
  return (
    <div className="rounded-[var(--radius-panel)] border border-border bg-muted p-3">
      <p className="text-xs font-medium text-foreground">A percentile goal is not any of these</p>
      <ul className="mt-1 grid gap-0.5 text-[13px] leading-relaxed text-muted-foreground sm:grid-cols-2">
        <li>Not a percentage of a paper.</li>
        <li>Not a raw-marks equivalent.</li>
        <li>Not a normalized score.</li>
        <li>Not an official cutoff or a chance of selection.</li>
      </ul>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
        The app never estimates a percentile for you — it only records what a platform or result
        sheet reported.
      </p>
    </div>
  );
}

/** The target in force for the active tier, as the dashboard draws it. Read only. */
function ActiveTargetCard({
  examName,
  target,
}: {
  examName: string;
  target: EffectiveTargetDto | null;
}) {
  if (!target) return null;
  const percent =
    target.marks == null || target.maxScore === 0 ? null : (target.marks / target.maxScore) * 100;
  return (
    <PanelCard
      icon="award"
      title="Today's reference"
      description={`${examName} · ${target.source === "none" ? "no target set" : sourceLabel(target)}`}
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-serif text-[1.75rem] leading-none tabular-nums">
          {target.marks == null ? "—" : n(target.marks)}
        </span>
        <span className="text-xs text-muted-foreground">/ {target.maxScore}</span>
        {percent != null && (
          <span className="text-xs tabular-nums text-muted-foreground">
            · {n(percent)}% of the paper
          </span>
        )}
      </div>
      <p className="mt-1 text-[13px] text-muted-foreground">
        The dashboard draws this as a reference line on the charts for this tier. Change it under
        Per tier.
      </p>
    </PanelCard>
  );
}

export { PercentileExplainer, targetForSignature, tierLabel };
