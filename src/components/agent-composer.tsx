"use client";

import * as React from "react";
import { cn } from "@/components/ui/class-names";

/**
 * Hairline Agent Composer, adapted as SSC's one composer surface.
 *
 * Product behavior stays with the feature: this shell owns the rounded focus
 * boundary, attached context strip, writing layout and file-drop presentation.
 * Callers supply their own commands, uploads, counter and submit controls.
 */
export interface AgentComposerProps extends Omit<
  React.FormHTMLAttributes<HTMLFormElement>,
  "children"
> {
  formRef?: React.Ref<HTMLFormElement>;
  topStrip?: React.ReactNode;
  trailingStrip?: React.ReactNode;
  attachments?: React.ReactNode;
  leadingControls?: React.ReactNode;
  controls?: React.ReactNode;
  actions?: React.ReactNode;
  commandOverlay?: React.ReactNode;
  disabledMessage?: React.ReactNode;
  dropState?: React.ReactNode;
  children: React.ReactNode;
}

export function AgentComposer({
  formRef,
  topStrip,
  trailingStrip,
  attachments,
  leadingControls,
  controls,
  actions,
  commandOverlay,
  disabledMessage,
  dropState,
  children,
  className,
  ...props
}: AgentComposerProps) {
  return (
    <form
      ref={formRef}
      data-agent-composer-surface=""
      className={cn(
        "@container/composer relative rounded-[var(--radius-ask)] bg-card shadow-[0_0_0_1px_var(--border)] transition-shadow duration-200 focus-within:shadow-[0_0_0_1px_color-mix(in_oklab,var(--foreground)_22%,transparent)]",
        className,
      )}
      {...props}
    >
      <div
        data-agent-composer-strip=""
        className="flex h-8 min-w-0 items-center gap-related rounded-t-[var(--radius-ask)] border-b border-border/60 bg-muted/45 px-related text-xs text-muted-foreground pointer-coarse:h-11"
      >
        <div className="flex min-w-0 flex-1 items-stretch">{topStrip}</div>
        {trailingStrip ? (
          <div className="ml-auto flex h-full shrink-0 [&>span]:h-full">{trailingStrip}</div>
        ) : null}
      </div>

      {commandOverlay}
      {disabledMessage}

      <div className="relative p-1.5">
        {attachments}
        <div data-composer-writing-area="" className="relative">
          {children}
        </div>

        <div className="flex min-h-12 flex-wrap items-end gap-related px-related pb-related pt-related sm:min-h-11">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-related">
            {leadingControls}
            {controls}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-related">{actions}</div>
        </div>
      </div>

      {dropState}
    </form>
  );
}
