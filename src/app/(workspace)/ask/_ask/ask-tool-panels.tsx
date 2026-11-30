"use client";

import * as React from "react";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { LogMockFlow, type LogMockPayload } from "@/components/shared/ai/log-mock-flow";
import { TodoAiComposer } from "@/components/shared/tasks/ai-composer";
import type { AiCredentialSummary } from "@/lib/ai/client-types";
import type { TaskSuggestion } from "@/lib/ai/task-suggestion";
import { cn } from "@/lib/utils";
import { NO_SCROLLBAR } from "@/lib/ui-scroll";

/* ─────────────────────────────────────────────────────────
 * THE TWO TOOL PANELS ON /ask
 *
 * They host the shared engines (shared/tasks/ai-composer.tsx and
 * shared/ai/log-mock-flow.tsx) inside the composer's expanding
 * panel, so a mode change never leaves the composer.
 *
 * Presentation only, and deliberately so:
 *   - the panel body is the single vertical scroll region; neither
 *     engine owns a scroller of its own, so nothing is nested;
 *   - closing a panel with unapplied work is the host's question to
 *     ask (an ApprovalCard above the composer), never the panel's;
 *   - nothing here writes, approves, or navigates. The engines keep
 *     their own server-confirmed apply and reviewed hand-off.
 * ───────────────────────────────────────────────────────── */

/**
 * The panel's one scroll region.
 *
 * Bounded against the viewport, not the panel's content: the dock sits at the
 * bottom of a fixed-height column (`h-[calc(100dvh-7.5rem)]`), so a panel taller
 * than the space left over pushed the mode switcher — the control that closes
 * it — below the fold (measured: Mock clipped at 375×812 and 1024×768 before
 * this). The budget is worst case, in the same spirit as the root's own
 * subtraction: 7.5rem of chrome above the column, the compact page header
 * (~5rem), the notice bands (~3rem) and the dock's own rows (~8.5rem). Never
 * `flex-1`, so a short draft does not park dead space inside the composer.
 */
const PANEL_BODY = cn(
  "max-h-[min(calc(100dvh-24rem),520px)] overflow-y-auto overscroll-contain px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 sm:px-4",
  NO_SCROLLBAR,
);

function PanelHeader({
  title,
  description,
  onClose,
}: {
  title: string;
  description: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 pb-2.5">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted-foreground">
          {title}
        </p>
        <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
          {description}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onClose}
        aria-label={`Close the ${title.toLowerCase()} panel`}
        icon={<Icon name="close" size={13} />}
        className="shrink-0"
      >
        Close
      </Button>
    </div>
  );
}

export function TodoToolPanel({
  configured,
  suggestion,
  onAiConfigured,
  onDirtyChange,
  onApplied,
  onClose,
}: {
  configured: boolean;
  /** A chat task suggestion seeds the normal editable review flow. */
  suggestion?: TaskSuggestion | null;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onDirtyChange: (dirty: boolean) => void;
  onApplied: (count: number, labels: string[]) => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col">
      <PanelHeader
        title="Todo tool"
        description="Describe the work; every change is reviewed before anything is saved."
        onClose={onClose}
      />
      <div className={PANEL_BODY}>
        <TodoAiComposer
          key={suggestion?.title ?? "todos"}
          variant="panel"
          compact={false}
          configured={configured}
          initialSuggestion={
            suggestion
              ? {
                  title: suggestion.title,
                  dueDate: suggestion.dueDate ?? undefined,
                  priority: suggestion.priority,
                  notes: suggestion.notes || undefined,
                }
              : undefined
          }
          onAiConfigured={onAiConfigured}
          onDirtyChange={onDirtyChange}
          onApplied={onApplied}
        />
      </div>
    </div>
  );
}

export function MockToolPanel({
  configured,
  visionEnabled,
  images,
  onImagesChange,
  onAiConfigured,
  onDirtyChange,
  onLogMock,
  onClose,
}: {
  configured: boolean;
  visionEnabled: boolean;
  /** Screenshots the composer's paperclip prepared. */
  images: string[];
  onImagesChange: (images: string[]) => void;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onDirtyChange: (dirty: boolean) => void;
  onLogMock: (draft: LogMockPayload) => void;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col">
      <PanelHeader
        title="Mock tool"
        description="Paste a scorecard or attach a screenshot; the mock form stays the only save path."
        onClose={onClose}
      />
      <div className={PANEL_BODY}>
        <LogMockFlow
          variant="panel"
          configured={configured}
          visionEnabled={visionEnabled}
          initialImages={images}
          onImagesChange={onImagesChange}
          onAiConfigured={onAiConfigured}
          onDirtyChange={onDirtyChange}
          onLogMock={onLogMock}
        />
      </div>
    </div>
  );
}
