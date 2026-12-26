"use client";

import * as React from "react";
import { BorderBeam } from "border-beam";
import { useThemePrefs } from "@/components/ui/theme-style-provider";

/* ─────────────────────────────────────────────────────────
 * AGENT COMPOSER: one shell for evidence, intent, scope and action
 *
 * The shell owns:
 *   - the attached top strip (host-supplied usage control on the right)
 *   - the one non-wrapping, focusable horizontal attachments row
 *   - the writing field and status area
 *   - the bottom dock, including the optional scope + action capsule
 *   - drag/drop presentation
 *
 * Callers supply the real controls. A caller must place a mode picker and
 * command button in `leading`, and the Send/Stop button in `trailing`. Todo
 * supplies its real date range through `scope`; Chat and Mock omit it so the
 * right capsule is Send-only with no empty label.
 * ───────────────────────────────────────────────────────── */

export interface AgentComposerProps extends Omit<
  React.FormHTMLAttributes<HTMLFormElement>,
  "onSubmit" | "children"
> {
  formRef?: React.Ref<HTMLFormElement>;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
  /** Host-owned content at the left edge of the attached strip. */
  topStrip?: React.ReactNode;
  /** Host-owned trailing content, normally the context-window ring. */
  stripTrailing?: React.ReactNode;
  /** Floating content above the composer, e.g. the command suggestion menu. */
  before?: React.ReactNode;
  /** Chips passed directly as children of the one horizontal scroller. Never pass a nested row. */
  attachments?: React.ReactNode;
  attachmentsLabel?: string;
  /** Folded status or disabled explanation above the field. */
  status?: React.ReactNode;
  field: React.ReactNode;
  /** Bottom-dock leading cluster: paperclip, command discovery, mode picker. */
  leading?: React.ReactNode;
  /** Optional mode-owned scope segment inside the right action capsule (Todo's date range). */
  scope?: React.ReactNode;
  /** Primary action inside the right capsule: Send/Stop/Sending. */
  trailing?: React.ReactNode;
  dragging?: boolean;
  dropLabel?: React.ReactNode;
}

const DRAG_MORPH = "cubic-bezier(0.16,1,0.3,1)";

export function AgentComposer({
  formRef,
  onSubmit,
  topStrip,
  stripTrailing,
  before,
  attachments,
  attachmentsLabel = "Attachments, scroll horizontally for more",
  status,
  field,
  leading,
  scope,
  trailing,
  dragging = false,
  dropLabel = "Drop files to attach",
  className = "",
  ...props
}: AgentComposerProps) {
  const hasStrip = Boolean(topStrip || stripTrailing);
  const hasCapsule = Boolean(scope || trailing);

  return (
    <div className="relative w-full">
      {before}
      <form
        ref={formRef}
        data-agent-composer=""
        onSubmit={onSubmit}
        className={`@container relative overflow-hidden rounded-[var(--radius-ask)] border border-border bg-card text-card-foreground shadow-[0_10px_30px_color-mix(in_oklab,var(--foreground)_8%,transparent)] transition-[border-color,box-shadow] focus-within:border-primary/40 focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_7%,transparent)] ${className}`}
        {...props}
      >
        {hasStrip ? (
          <div
            data-agent-composer-strip=""
            className="flex min-h-8 min-w-0 items-center justify-between gap-2 border-b border-border bg-muted/65 px-2 pointer-coarse:min-h-11"
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5">{topStrip}</div>
            {stripTrailing ? (
              <div className="ml-auto flex shrink-0 items-center">{stripTrailing}</div>
            ) : null}
          </div>
        ) : null}

        <div data-agent-composer-body="" className="relative">
          {attachments ? (
            <div className="px-2.5 pt-2">
              <div
                data-agent-composer-attachments=""
                role="group"
                aria-label={attachmentsLabel}
                tabIndex={0}
                className="flex max-w-full scroll-smooth touch-pan-x flex-nowrap gap-1.5 overflow-x-auto overflow-y-hidden rounded-lg p-0.5 [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
              >
                {attachments}
              </div>
            </div>
          ) : null}

          {status ? (
            <div
              data-agent-composer-status=""
              className="px-3 pb-1 pt-1 text-xs leading-5 text-muted-foreground"
            >
              {status}
            </div>
          ) : null}

          <div data-agent-composer-field="" className="relative px-2.5 pb-1 pt-1.5">
            {field}
          </div>

          <div
            data-agent-composer-dock=""
            className="flex min-h-12 min-w-0 flex-wrap items-center gap-x-2 gap-y-2 px-2 pb-2 pt-1 pointer-coarse:min-h-14 sm:min-h-11"
          >
            <div
              data-agent-composer-leading=""
              className="flex min-h-9 min-w-0 max-w-full items-center gap-1 pointer-coarse:min-h-11 pointer-coarse:gap-2"
            >
              {leading}
            </div>

            {hasCapsule ? (
              <div
                data-agent-composer-capsule=""
                className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-card p-0.5 shadow-[0_1px_2px_color-mix(in_oklab,var(--foreground)_6%,transparent)] pointer-coarse:gap-1 pointer-coarse:p-1"
              >
                {scope ? (
                  <div data-agent-composer-scope="" className="min-w-0 shrink-0">
                    {scope}
                  </div>
                ) : null}
                {trailing ? (
                  <div data-agent-composer-action="" className="shrink-0">
                    {trailing}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div
          aria-hidden="true"
          data-agent-composer-drop=""
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-background/85 px-4 text-center text-xs font-medium text-foreground"
          style={{
            opacity: dragging ? 1 : 0,
            transition: `opacity 200ms ${DRAG_MORPH}`,
          }}
        >
          {dropLabel}
        </div>
      </form>
    </div>
  );
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );

/**
 * The Ask composer's racing-green ring. The moving beam is four seconds; reduced
 * motion keeps the state cue as a stationary 1.5px ring. Production PromptComposer
 * will adopt this wrapper after the design screen gate.
 */
export function AgentComposerBeam({
  active,
  theme,
  children,
}: {
  active: boolean;
  /** Overrides the provider mode for a nested palette sample. */
  theme?: "light" | "dark";
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const { resolvedMode } = useThemePrefs();
  const beamTheme = theme ?? resolvedMode;

  return (
    <div className="relative w-full">
      <BorderBeam
        data-composer-beam-effect=""
        active={active && !reduced}
        size="md"
        colorVariant="mono"
        theme={beamTheme}
        staticColors
        duration={4}
        strength={1}
        glowSize={0}
        borderRadius={18}
        className="isolate w-full rounded-[var(--radius-ask)]"
        style={{ overflow: "visible" }}
        css={`
          [data-beam="{id}"]::after {
            opacity: 0;
            transition: opacity var(--beam-fade-{id}, 0ms) linear;
          }
          [data-beam="{id}"][data-active]::after,
          [data-beam="{id}"][data-fading]::after {
            padding: 0.09375rem;
            opacity: var(--beam-opacity-{id}, 1) !important;
            background: conic-gradient(
              from var(--beam-angle-{id}),
              transparent 0deg,
              color-mix(in oklab, var(--ask-beam) 45%, transparent) 28deg,
              var(--ask-beam) 58deg,
              color-mix(in oklab, var(--ask-beam) 55%, transparent) 88deg,
              transparent 126deg
            ) !important;
            -webkit-mask:
              linear-gradient(#fff 0 0) content-box,
              linear-gradient(#fff 0 0);
            -webkit-mask-composite: xor;
            mask:
              linear-gradient(#fff 0 0) content-box,
              linear-gradient(#fff 0 0);
            mask-composite: exclude;
          }
        `}
      >
        {children}
      </BorderBeam>
      {active && reduced ? (
        <span
          aria-hidden="true"
          data-composer-beam-static=""
          className="pointer-events-none absolute inset-0 rounded-[var(--radius-ask)] shadow-[inset_0_0_0_0.09375rem_var(--ask-beam)]"
        />
      ) : null}
    </div>
  );
}
