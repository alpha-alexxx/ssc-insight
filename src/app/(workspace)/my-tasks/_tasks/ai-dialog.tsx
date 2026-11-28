"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { toast } from "@/components/toast-stack";
import { TodoAiComposer } from "@/components/shared/tasks/ai-composer";
import { useAiWorkspace } from "@/components/use-ai-workspace";
import { useInvalidateTodos } from "@/components/use-todos-data";

/**
 * The AI todo assistant for /my-tasks: the same centered-dialog grammar the
 * /ask tool dialogs use. The composer's two-step flow (describe → review
 * ledger → Apply) is untouched; this host adds the house dirty guard —
 * closing with an unapplied draft asks "Discard this unapplied draft?" in
 * the dialog's own footer, never a nested modal. Hidden entirely when no AI
 * provider is configured.
 */
export function AiTaskDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const ai = useAiWorkspace();
  const enabled = Boolean(ai.aiStatus?.enabled);
  const invalidateTodos = useInvalidateTodos();
  // Each open mounts a fresh composer, so a discarded draft never survives.
  const [session, setSession] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (!enabled) return null;

  const reallyClose = () => {
    onOpenChange(false);
    setConfirming(false);
    setDirty(false);
    setSession((value) => value + 1);
  };
  const requestClose = () => {
    if (dirty) setConfirming(true);
    else reallyClose();
  };

  return (
    <Dialog
      open={open}
      size="lg"
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
      title="Plan tasks with AI"
      description="Describe the work; review every draft before anything is applied."
      footer={
        confirming ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-foreground">
              Discard this unapplied draft?
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Keep editing
              </Button>
              <Button variant="destructive" size="sm" onClick={reallyClose}>
                Discard
              </Button>
            </div>
          </div>
        ) : undefined
      }
    >
      {confirming ? (
        <p className="text-sm text-muted-foreground">
          Nothing is saved until you apply it — the draft and any edits you
          made will be lost.
        </p>
      ) : (
        <TodoAiComposer
          key={session}
          variant="page"
          configured
          onDirtyChange={setDirty}
          onChanged={invalidateTodos}
          onApplied={(count) => {
            invalidateTodos();
            toast.success(`${count} ${count === 1 ? "change" : "changes"} applied`, {
              description: "Your board reflects it now.",
            });
          }}
        />
      )}
    </Dialog>
  );
}
