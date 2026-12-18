"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast-stack";
import { TodoAiComposer, type TodoWindow } from "@/features/tasks/client/ai-composer";
import { useAiWorkspace } from "@/features/ai/client/use-ai-workspace";
import { useInvalidateTodos } from "@/features/tasks/client/use-todos-data";
import { shortDate } from "@/platform/format";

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
 *  3. Dirty guard — closing with an unapplied draft switches this same dialog
 *     to its confirmation step: the header asks and the footer answers. Only
 *     the explicit "Discard draft" button can throw work away.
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

  const step: Step = reviewing ? 2 : 1;
  const windowLabel = formatWindow(planningWindow);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      {confirming ? (
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Discard this unapplied draft?</DialogTitle>
            <DialogDescription>
              The draft and any edits you made will be lost. Nothing has been saved yet.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Keep editing to return to your draft, or discard it and close this dialog.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button ref={keepEditingRef} type="button" variant="ghost" onClick={keepEditing}>
              Keep editing
            </Button>
            <Button type="button" variant="destructive" onClick={reallyClose}>
              Discard draft
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : (
        <DialogContent size="lg">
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
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    <PlainIcon name="calendar" size={10} />
                    {windowLabel}
                  </span>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* The dialog body is the single scroll region; the composer grows
              naturally so Ask and My Tasks share one scrolling contract. */}
          <DialogBody>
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
        </DialogContent>
      )}
    </Dialog>
  );
}

/** The step pill in the dialog header: the step name on the accent tint. */
function StepIndicator({ current }: { current: Step }) {
  return (
    <div
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-xs font-semibold uppercase tracking-[0.08em] text-primary"
      role="status"
      aria-label={`Step ${current} of 2: ${current === 1 ? "describe" : "review"}`}
    >
      <PlainIcon name="sparkles" size={14} />
      {current === 1 ? "Describe" : "Review"}
    </div>
  );
}
