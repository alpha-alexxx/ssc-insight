"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Dropzone } from "@/components/ui/dropzone";
import { useCloudUploads, useUploadSurface } from "@/features/storage/client/cloud-upload-provider";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast-stack";
import { api, ApiError } from "@/platform/http/browser-api-client";
import {
  draftCounts,
  draftToItems,
  type PlanDraft,
  type PlanDraftItem,
} from "@/features/ai/plan-extraction";
import type { AiStatus } from "@/features/ai/client-types";
import { istTodayIso, timeOfDayShort } from "@/platform/format";
import { PLAN_KIND_META, partitionNewItems, type PlanView } from "@/features/plans/domain";
import type { PlanCreateRequest, PlanItemCreateInput } from "@/features/plans/queries";
import { formatBytes } from "@/features/storage/file-view";
import { PlanTemplateActions } from "@/features/plans/client/plan-template-actions";

/**
 * Document → schedule, in three honest steps.
 *
 * 1. **Choose** — a PDF, Word, Excel, CSV, JSON or text file, plus the date
 *    the schedule starts on (which is what turns a document's "Day 12" into a
 *    real date; the model is never asked to do that arithmetic). A filled
 *    template (JSON/CSV/XLSX in the shape the copied AI prompt asks for) is
 *    read locally, so it works even without an AI provider configured.
 * 2. **Review** — the AI draft as an editable table. Rows with a blocker are
 *    excluded, every row can be edited or dropped, and nothing has been written.
 * 3. **Add** — one explicit commit into a new schedule or an existing one.
 *
 * The dialog therefore never saves on its own: the same read-only guarantee the
 * mock extractor holds. When AI is not configured the first step says so and
 * links to the provider settings instead of pretending to parse.
 */

const ACCEPT = ".pdf,.docx,.xlsx,.csv,.json,.txt";
const MAX_BYTES = 3 * 1024 * 1024;

type Step = "choose" | "review";

/** A review row plus the user's own include/exclude choice. Manual exclusions
 * stay excluded even after a later edit resolves the row's blockers. */
type DraftRow = PlanDraftItem & { manualExclude?: boolean };
type RowFieldErrors = { date?: string; time?: string };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** null = explicit clear, "invalid" = malformed/nonexistent date. */
function readIsoDate(value: string): string | null | "invalid" {
  const text = value.trim();
  if (!text) return null;
  const match = ISO_DATE.exec(text);
  if (!match) return "invalid";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return "invalid";
  return `${match[1]}-${match[2]}-${match[3]}`;
}
/** null = explicit clear (all-day row), "invalid" = outside 00:00–23:59. */
function readClockTime(value: string): number | null | "invalid" {
  const text = value.trim();
  if (!text) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match) return "invalid";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return "invalid";
  return hour * 60 + minute;
}
function clockText(minute: number | null): string {
  if (minute == null) return "";
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export function PlanImportDialog({
  open,
  onOpenChange,
  plans,
  onCreatePlan,
  onAppend,
  onCommitted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: readonly PlanView[];
  onCreatePlan: (input: PlanCreateRequest) => Promise<PlanView>;
  onAppend: (planId: string, items: PlanItemCreateInput[]) => Promise<PlanView>;
  /** Called with the plan the rows landed in, so the caller can navigate. */
  onCommitted?: (plan: PlanView) => void;
}) {
  /* State initialises from the props and is reset by the caller's `key`, so
     reopening starts at step one without an effect cascading a setState. The
     one effect reads the AI status, and it only sets state from the promise
     callback. */
  const [step, setStep] = useState<Step>("choose");
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [planStartDate, setPlanStartDate] = useState<string | null>(() => istTodayIso());
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState<"new" | string>("new");
  const [fileName, setFileName] = useState("");
  /** The document's staging row: stored before the read, gone within a day. */
  const [storedFile, setStoredFile] = useState<{
    id: string;
    name: string;
    byteSize: number;
    hoursLeft: number | null;
    /** The local file this row holds, so retrying it reuses the same upload. */
    source: File;
  } | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [rowErrors, setRowErrors] = useState<Record<string, RowFieldErrors>>({});
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const uploads = useCloudUploads();
  useUploadSurface(open);
  /** Bumped on close and unmount so a late upload never reopens a review. */
  const generation = useRef(0);
  /** The in-flight read's abort controller; cancelling closes the request. */
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!open) {
      generation.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [open]);
  useEffect(
    () => () => {
      generation.current += 1;
      abortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void api<AiStatus>("/api/ai/status")
      .then((status) => {
        if (!cancelled) setAi(status);
      })
      .catch(() => {
        if (!cancelled) setAi(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const aiReady = ai?.enabled ?? false;
  /* Our templates are read without a model; everything else needs the AI
     reader. A template-shaped file still reaches review when AI is off. */
  const templateCapable = file !== null && /\.(json|csv|xlsx)$/i.test(file.name);

  const counts = useMemo(() => {
    if (!draft) return { ready: 0, needsLook: 0, total: 0, included: 0 };
    return draftCounts({ ...draft, items: rows });
  }, [draft, rows]);

  const selectedIds = useMemo(() => rows.filter((row) => row.include).map((row) => row.id), [rows]);

  const read = async () => {
    if (!file) {
      toast.error("Choose a file first");
      return;
    }
    setReading(true);
    const started = generation.current;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      // The document is stored FIRST (source "schedule": a one-day staging
      // row, swept by the daily cron), then the importer reads those bytes
      // back by id — no 3 MB base64 in the JSON body, and the same file is
      // visible on the Storage page with its countdown. The workspace queue
      // owns the transfer, so closing this dialog mid-upload cannot lose it.
      // Retrying the same file reuses its staging row instead of uploading a
      // second copy.
      let stored = storedFile?.source === file ? storedFile : null;
      if (!stored) {
        const [uploaded] = await uploads.upload([file], "schedule");
        if (started !== generation.current) return;
        stored = {
          id: uploaded.id,
          name: uploaded.name,
          byteSize: uploaded.byteSize,
          hoursLeft: uploaded.hoursLeft,
          source: file,
        };
        setStoredFile(stored);
      }
      if (controller.signal.aborted) {
        if (started === generation.current) toast.info("Read cancelled");
        return;
      }
      const response = await api<{ draft: PlanDraft; parsedBy?: "template" | "ai" }>(
        "/api/ai/plan-import",
        {
          method: "POST",
          body: JSON.stringify({
            fileId: stored.id,
            ...(planStartDate ? { planStartDate } : {}),
          }),
          signal: controller.signal,
        },
      );
      if (started !== generation.current) return;
      /* The route already returns a normalised draft (dates resolved against
         the start date, times parsed to minutes, issues attached), so it is
         used as-is: re-normalising it here would drop every startTime, because
         a draft row carries minutes, not the model's time text. */
      const next = response.draft;
      setFileName(file.name);
      setDraft(next);
      setRows(next.items);
      setTitle(next.title ?? stripExtension(file.name));
      setStep("review");
      if (response.parsedBy === "template") {
        toast.success("Template read", {
          description: "Rows polished and ready to review — nothing saved yet.",
        });
      }
    } catch (cause) {
      // Cancelling is the user's own action, not a failed read.
      if (controller.signal.aborted) {
        if (started === generation.current) toast.info("Read cancelled");
        return;
      }
      if (started !== generation.current) return;
      // The staging row is gone (swept after a day): the next attempt uploads
      // the file again instead of retrying a dead id.
      if (cause instanceof ApiError && cause.status === 404) setStoredFile(null);
      toast.error("Couldn't read that document", {
        description:
          cause instanceof Error
            ? cause.message
            : "The upload may still be on the Storage page — check there if it keeps failing.",
      });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setReading(false);
    }
  };

  /** Stop an in-flight read: the server aborts and bills only completed work. */
  const cancelRead = () => {
    abortRef.current?.abort();
  };

  /**
   * A hand edit re-decides that row: the issues the user just resolved are
   * dropped, and the row joins the commit once it has a date and a title with
   * no blocker left. Without this, fixing a row by hand left it excluded and
   * the commit count stuck at zero.
   */
  const patchRow = useCallback((id: string, patch: Partial<DraftRow>) => {
    setRows((current) =>
      current.map((row) => {
        if (row.id !== id) return row;
        const merged = { ...row, ...patch };
        const resolved = new Set<string>();
        if (merged.date) resolved.add("MISSING_DATE");
        if (merged.title.trim()) resolved.add("MISSING_TITLE");
        if (patch.startMinute !== undefined) resolved.add("INVALID_TIME_TEXT");
        const issues = merged.issues.filter((issue) => !resolved.has(issue.code));
        const blocked = issues.some((issue) => issue.severity === "blocker");
        return {
          ...merged,
          issues,
          include:
            merged.manualExclude === true
              ? false
              : Boolean(merged.date) && Boolean(merged.title.trim()) && !blocked,
        };
      }),
    );
  }, []);
  const setRowError = useCallback((id: string, key: keyof RowFieldErrors, message: string) => {
    setRowErrors((current) => {
      const existing = current[id];
      if (!existing && !message) return current;
      if ((existing?.[key] ?? "") === message) return current;
      const next = { ...current, [id]: { ...existing, [key]: message || undefined } };
      return next;
    });
  }, []);

  const columns: DataTableColumn<DraftRow>[] = useMemo(
    () => [
      {
        key: "date",
        header: "Date",
        width: "118px",
        sortable: true,
        editable: true,
        value: (row) => row.date ?? "",
        cell: (row) => (
          <span className={row.date ? "tabular-nums" : "text-destructive"}>
            {row.date ?? "No date"}
          </span>
        ),
      },
      {
        key: "startMinute",
        header: "Time",
        width: "84px",
        editable: true,
        value: (row) => (row.startMinute == null ? "" : timeOfDayShort(row.startMinute)),
        cell: (row) =>
          row.startMinute == null ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            <span className="tabular-nums">{timeOfDayShort(row.startMinute)}</span>
          ),
      },
      {
        key: "title",
        header: "Item",
        sortable: true,
        searchable: true,
        editable: true,
        card: "title",
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{row.title || "Untitled"}</span>
            {row.issues.some((issue) => issue.severity === "blocker") && (
              <span className="shrink-0 rounded-full bg-destructive/10 px-1.5 py-0.5 text-xs font-medium text-destructive">
                Fix
              </span>
            )}
          </span>
        ),
      },
      {
        key: "kind",
        header: "Kind",
        width: "104px",
        card: "subtitle",
        value: (row) => row.kind,
        cell: (row) => <span>{PLAN_KIND_META[row.kind].label}</span>,
      },
    ],
    [],
  );

  const commit = async () => {
    if (!draft) return;
    const items = draftToItems({ ...draft, items: rows });
    if (!items.length) {
      toast.error("Nothing to add yet", {
        description: "Every row still needs a date and a title.",
      });
      return;
    }
    setSaving(true);
    try {
      if (destination === "new") {
        const plan = await onCreatePlan({
          title: title.trim() || stripExtension(fileName) || "Imported schedule",
          sourceLabel: fileName || null,
          items,
        });
        onCommitted?.(plan);
        toast.success("Schedule added to your calendar", {
          description: `${items.length} row${items.length === 1 ? "" : "s"} · ${plan.title}`,
        });
      } else {
        const existing = plans.find((plan) => plan.id === destination);
        const { fresh, duplicates } = existing
          ? partitionNewItems(existing.items, items)
          : { fresh: items.map((_, index) => index), duplicates: [] };
        const toAdd = fresh.map((index) => items[index]!);
        if (!toAdd.length) {
          toast.info("Nothing new to add", {
            description: "Those rows are already on that schedule.",
          });
          return;
        }
        const plan = await onAppend(destination, toAdd);
        onCommitted?.(plan);
        toast.success(`Added to ${plan.title}`, {
          description: duplicates.length
            ? `${toAdd.length} added · ${duplicates.length} already there`
            : `${toAdd.length} row${toAdd.length === 1 ? "" : "s"} added`,
        });
      }
      onOpenChange(false);
    } catch (cause) {
      toast.error("Couldn't save the schedule", {
        description: cause instanceof Error ? cause.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const destinationOptions = useMemo(
    () => [
      { value: "new", label: "Start a new schedule" },
      ...plans.map((plan) => ({
        value: plan.id,
        label: `Add to ${plan.title}`,
      })),
    ],
    [plans],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" dismissible={!saving}>
        <DialogHeader>
          <DialogTitle>Import a schedule from a document</DialogTitle>
          <DialogDescription>
            PDF, Word, Excel, CSV, JSON or text — read by AI (or locally for a filled template),
            reviewed by you, saved only when you say so.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {step === "choose" ? (
            <div className="flex flex-col gap-4">
              {ai && !aiReady && (
                <Alert
                  tone="warning"
                  title="AI isn't configured"
                  action={
                    <Link
                      href="/settings?tab=ai"
                      className="text-xs font-medium text-primary hover:text-primary/80"
                    >
                      Open settings
                    </Link>
                  }
                >
                  Reading a PDF, Word or text document needs a model. Add a provider and key in
                  Settings → AI provider, or pick JSON, CSV or XLSX below, copy the AI prompt and
                  let another AI write that file from your PDF — files in that shape are read
                  without AI.
                </Alert>
              )}
              <Dropzone
                accept={ACCEPT}
                maxFiles={1}
                multiple={false}
                maxSize={MAX_BYTES}
                title="Drop the planning document"
                hint="PDF, DOCX, XLSX, CSV, JSON or TXT · up to 3 MB"
                onFiles={(files: File[]) => setFile(files[0] ?? null)}
              />
              <DatePicker
                label="The schedule starts on"
                value={planStartDate}
                onValueChange={setPlanStartDate}
                hint="Used to turn a document's “Day 12” into a real date"
              />
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <p className="text-xs text-muted-foreground">
                  Extracted the PDF somewhere else? Pick JSON, CSV or XLSX, copy the AI prompt, let
                  another AI write the file from your PDF, then drop it here — the rows are polished
                  for review without calling a model.
                </p>
                <PlanTemplateActions />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {storedFile ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Stored as {storedFile.name} ({formatBytes(storedFile.byteSize)})
                  {storedFile.hoursLeft !== null ? ` · deletes in ~${storedFile.hoursLeft}h` : ""}
                  {" · "}
                  <Link
                    href="/storage"
                    className="font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
                  >
                    Files
                  </Link>
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Schedule title"
                  value={title}
                  onValueChange={setTitle}
                  placeholder="November institute schedule"
                />
                <Select
                  label="Put the rows in"
                  options={destinationOptions}
                  value={destination}
                  onValueChange={setDestination}
                />
              </div>

              <p role="status" className="text-[12px] text-muted-foreground">
                <span className="font-medium text-foreground tabular-nums">{counts.included}</span>{" "}
                of {counts.total} rows will be added
                {counts.needsLook > 0 && <> · {counts.needsLook} need a look</>}
                {draft?.warnings.length ? <> · {draft.warnings.length} warnings</> : null}
              </p>

              {draft && draft.warnings.length > 0 && (
                <Alert tone="warning" title="What the reader wasn't sure about">
                  <ul className="list-disc pl-4">
                    {draft.warnings.slice(0, 6).map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              <DataTable
                columns={columns}
                rows={rows}
                noun={["row", "rows"]}
                label="Imported schedule rows"
                selectable
                selected={selectedIds}
                onSelectedChange={(ids) => {
                  const set = new Set(ids);
                  setRows((current) =>
                    current.map((row) => ({
                      ...row,
                      include: set.has(row.id),
                      manualExclude: !set.has(row.id),
                    })),
                  );
                }}
                pageSize={50}
                onEdit={(row, key, value) => {
                  if (key === "date") {
                    const date = readIsoDate(value);
                    if (date === "invalid") {
                      setRowError(row.id, "date", "Enter a real date as YYYY-MM-DD.");
                      return;
                    }
                    setRowError(row.id, "date", "");
                    patchRow(row.id, { date });
                    return;
                  }
                  if (key === "startMinute") {
                    const minute = readClockTime(value);
                    if (minute === "invalid") {
                      setRowError(row.id, "time", "Enter a time between 00:00 and 23:59.");
                      return;
                    }
                    setRowError(row.id, "time", "");
                    patchRow(row.id, { startMinute: minute });
                    return;
                  }
                  if (key === "title") patchRow(row.id, { title: value.slice(0, 200) });
                }}
                renderDetail={(row) => (
                  <div className="flex flex-col gap-3 py-2 text-[12px]">
                    <div className="flex flex-col gap-3 rounded-xl bg-muted/30 p-3 shadow-[inset_0_0_0_1px_var(--border)]">
                      <p className="text-xs font-medium text-foreground">Edit row</p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <DatePicker
                          label="Date"
                          value={row.date}
                          error={rowErrors[row.id]?.date}
                          hint="YYYY-MM-DD"
                          onValidityChange={(valid) => {
                            if (valid) setRowError(row.id, "date", "");
                          }}
                          onValueChange={(value) => {
                            setRowError(row.id, "date", "");
                            patchRow(row.id, { date: value });
                          }}
                        />
                        <CorrectionTimeField
                          value={row.startMinute}
                          error={rowErrors[row.id]?.time}
                          onCommit={(minute) => {
                            setRowError(row.id, "time", "");
                            patchRow(row.id, { startMinute: minute });
                          }}
                          onInvalid={(message) => setRowError(row.id, "time", message)}
                        />
                        <Input
                          label="Title"
                          value={row.title}
                          placeholder="What this row is"
                          onValueChange={(value) =>
                            patchRow(row.id, { title: value.slice(0, 200) })
                          }
                        />
                      </div>
                    </div>
                    {row.issues.length === 0 ? (
                      <p className="text-muted-foreground">Nothing to check on this row.</p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {row.issues.map((issue, index) => (
                          <li
                            key={`${issue.code}-${index}`}
                            className={
                              issue.severity === "blocker"
                                ? "text-destructive"
                                : "text-muted-foreground"
                            }
                          >
                            {issue.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              />
            </div>
          )}
        </DialogBody>
        <DialogFooter className={step === "review" ? "sm:justify-between" : undefined}>
          {step === "choose" ? (
            <>
              {reading ? (
                <Button variant="ghost" onClick={cancelRead}>
                  Cancel
                </Button>
              ) : (
                <DialogClose asChild>
                  <Button variant="ghost">Cancel</Button>
                </DialogClose>
              )}
              <Button
                loading={reading}
                disabled={!file || (!aiReady && !templateCapable)}
                onClick={() => void read()}
              >
                Read the document
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setStep("choose")} disabled={saving}>
                Back
              </Button>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <DialogClose asChild>
                  <Button variant="ghost" disabled={saving}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  loading={saving}
                  disabled={counts.included === 0}
                  onClick={() => void commit()}
                >
                  {counts.included === 0
                    ? "Add 0 items"
                    : `Add ${counts.included} item${counts.included === 1 ? "" : "s"}`}
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function stripExtension(name: string): string {
  return name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

/** Time correction field: keeps the raw text while it is invalid instead of
 * silently erasing the row's time. */
function CorrectionTimeField({
  value,
  error,
  onCommit,
  onInvalid,
}: {
  value: number | null;
  error?: string;
  onCommit: (minute: number | null) => void;
  onInvalid: (message: string) => void;
}) {
  const [text, setText] = useState(() => clockText(value));
  const last = useRef(value);
  useEffect(() => {
    if (last.current !== value) {
      last.current = value;
      setText(clockText(value));
    }
  }, [value]);
  return (
    <Input
      label="Time"
      value={text}
      placeholder="HH:MM"
      hint="24-hour, 00:00–23:59. Clear for an all-day row."
      error={error}
      onValueChange={(next) => {
        setText(next);
        const parsed = readClockTime(next);
        if (parsed === "invalid") {
          onInvalid("Enter a time between 00:00 and 23:59.");
          return;
        }
        last.current = parsed;
        onCommit(parsed);
      }}
    />
  );
}
