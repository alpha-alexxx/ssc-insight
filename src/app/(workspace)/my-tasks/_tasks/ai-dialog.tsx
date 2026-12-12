"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/button";
import { PlainIcon } from "@/components/icon";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/dialog";
import { toast } from "@/components/toast-stack";
import { TodoAiComposer, type TodoWindow } from "@/components/shared/tasks/ai-composer";
import { useAiWorkspace } from "@/components/use-ai-workspace";
import { useInvalidateTodos } from "@/components/use-todos-data";
import { shortDate } from "@/lib/format";

/**
 * AI task planner for /my-tasks.
 *
 * The composer owns describe → review → apply. This host owns the chrome:
 *
 *  1. Provider gate — renders nothing when no AI provider is configured.
 *  2. Window ownership — the dialog tracks the planning window (via the
 *     composer's `onRangeChange`) so it can display it in the header during
 *     review, alongside the step indicator. The composer's own picker (now at
 *     the top of its compose step) is the source of truth.
 *  3. Dirty guard — an in-dialog confirmation overlay when a close is
 *     attempted with an unapplied draft. Only the explicit "Discard draft"
 *     button can throw work away; Esc, backdrop click and the X bounce back.
 *  4. Draft lifecycle — every real close remounts the composer, so a
 *     discarded or applied draft can never resurface.
 */
export function AiTaskDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const enabled = Boolean(useAiWorkspace().aiStatus?.enabled);
  if (!enabled) return null;
  return <AiTaskDialogInner open={open} onOpenChange={onOpenChange} />;
}

type Step = 1 | 2;

function formatWindow(w: TodoWindow | null): string | null {
  if (!w?.date) return null;
  return w.endDate && w.endDate !== w.date
    ? `${shortDate(w.date)} – ${shortDate(w.endDate)}`
    : shortDate(w.date);
}

function AiTaskDialogInner({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const invalidateTodos = useInvalidateTodos();

  const [dirty, setDirty] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [planningWindow, setPlanningWindow] = useState<TodoWindow | null>(null);
  // Bumping this remounts the composer — the only way to bury a draft.
  const [draftKey, setDraftKey] = useState(0);

  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const discardRef = useRef<HTMLButtonElement>(null);

  const titleId = useId();
  const descId = useId();

  const reallyClose = useCallback(() => {
    setConfirming(false);
    setDirty(false);
    setReviewing(false);
    setPlanningWindow(null);
    setDraftKey((key) => key + 1);
    onOpenChange(false);
  }, [onOpenChange]);

  /** The single funnel for every close intent (X, backdrop, Esc). */
  const requestClose = useCallback(() => {
    if (confirming) setConfirming(false);
    else if (dirty) setConfirming(true);
    else reallyClose();
  }, [confirming, dirty, reallyClose]);

  // Closes that bypass requestClose (parent flips `open`, route change) still
  // bury the draft. This is React's "adjust state when a prop changes", not an
  // effect: the reset lands in the same render, before anything commits.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setConfirming(false);
      setDirty(false);
      setReviewing(false);
      setPlanningWindow(null);
    }
  }

  // A clean draft (e.g. after Apply) no longer needs a guard.
  const handleDirtyChange = useCallback((next: boolean) => {
    setDirty(next);
    if (!next) setConfirming(false);
  }, []);

  useEffect(() => {
    if (confirming) keepEditingRef.current?.focus();
  }, [confirming]);

  const keepEditing = useCallback(() => setConfirming(false), []);

  const handleApplied = useCallback(
    (count: number) => {
      invalidateTodos();
      setDirty(false);
      toast.success(`${count} ${count === 1 ? "change" : "changes"} applied`, {
        description: "Your board reflects it now.",
      });
    },
    [invalidateTodos],
  );

  // Two-button focus trap + Escape-to-dismiss for the overlay card.
  const onOverlayKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      keepEditing();
      return;
    }
    if (event.key !== "Tab") return;
    const first = keepEditingRef.current;
    const last = discardRef.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const step: Step = reviewing ? 2 : 1;
  const windowLabel = formatWindow(planningWindow);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent size="lg" className="relative overflow-hidden">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span
              className="hidden size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:flex"
              aria-hidden="true"
            >
              <PlainIcon name="calendar" size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-xl font-semibold sm:text-[1.375rem]">
                Plan tasks with AI
              </DialogTitle>
              <DialogDescription>
                {reviewing
                  ? "Review the proposed changes. Nothing is saved until you apply."
                  : "Describe the work. Every draft is reviewed before anything is applied."}
              </DialogDescription>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5 self-start">
              <StepIndicator current={step} />
              {reviewing && windowLabel && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  <PlainIcon name="calendar" size={10} />
                  {windowLabel}
                </span>
              )}
            </div>
          </div>
        </DialogHeader>

        {/* DialogBody is a non-scrolling flex column: the composer owns
            scrolling so its action rows can pin. */}
        <DialogBody scrollable={false} className="flex min-h-0 flex-1 flex-col">
          <TodoAiComposer
            key={draftKey}
            variant="page"
            configured
            range={planningWindow ?? undefined}
            onRangeChange={setPlanningWindow}
            onDirtyChange={handleDirtyChange}
            onTakeoverChange={setReviewing}
            onChanged={invalidateTodos}
            onApplied={handleApplied}
          />
        </DialogBody>

        {confirming && (
          <div
            className="absolute inset-0 z-50 flex items-center justify-center bg-background/70 px-4 backdrop-blur-sm"
            onClick={(event) => {
              if (event.target === event.currentTarget) keepEditing();
            }}
            onKeyDown={onOverlayKeyDown}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={descId}
              className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-sm font-bold text-destructive"
                  aria-hidden="true"
                >
                  !
                </span>
                <div className="min-w-0 flex-1">
                  <h2
                    id={titleId}
                    className="font-serif text-base font-medium leading-snug text-foreground"
                  >
                    Discard this draft?
                  </h2>
                  <p id={descId} className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    The draft and any edits you made will be lost. Nothing has been saved yet.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <Button ref={keepEditingRef} type="button" variant="ghost" onClick={keepEditing}>
                  Keep editing
                </Button>
                <Button ref={discardRef} type="button" variant="destructive" onClick={reallyClose}>
                  Discard draft
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The step pill in the dialog header: the step name on the accent tint. */
function StepIndicator({ current }: { current: Step }) {
  return (
    <div
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-primary"
      role="status"
      aria-label={`Step ${current} of 2: ${current === 1 ? "describe" : "review"}`}
    >
      <PlainIcon name="sparkles" size={14} />
      {current === 1 ? "Describe" : "Review"}
    </div>
  );
}
