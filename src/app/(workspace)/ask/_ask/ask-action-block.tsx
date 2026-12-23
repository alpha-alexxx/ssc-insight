"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/components/ui/class-names";

export type AskActionKind = "proposal" | "confirmation" | "receipt" | "blocked";

/**
 * One visual contract for things an answer can actually do. Domain records own
 * the verbs and callbacks. This surface never turns prose into an executable
 * instruction and only renders controls supplied by the Ask feature.
 */
export function AskActionBlock({
  kind,
  icon,
  title,
  description,
  meta,
  action,
  className,
}: {
  kind: AskActionKind;
  icon?: IconName;
  title: string;
  description?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const blocked = kind === "blocked";
  const receipt = kind === "receipt";
  const confirmation = kind === "confirmation";
  const glyph =
    icon ?? (receipt ? "check" : confirmation ? "shield" : blocked ? "warning" : "listChecks");

  return (
    <section
      aria-label={title}
      data-ask-action={kind}
      className={cn(
        "grid min-w-0 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border/85 bg-card/70 p-3 shadow-[0_1px_0_color-mix(in_oklab,var(--foreground)_4%,transparent)]",
        confirmation && "border-primary/20",
        blocked && "border-destructive/30",
        receipt && "bg-muted/35",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 items-center justify-center rounded-lg text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_12%,transparent)]",
          blocked ? "bg-destructive/10 text-destructive" : "bg-primary/[0.08]",
        )}
      >
        <Icon name={glyph} size={15} className="size-[15px]" />
      </span>
      <span className="min-w-0">
        <span className="block text-ask-title-sm font-semibold leading-5 text-foreground">
          {title}
        </span>
        {description ? (
          <span className="mt-0.5 block text-ask leading-[1.45] text-muted-foreground">
            {description}
          </span>
        ) : null}
        {meta ? (
          <span className="mt-1 block text-ask leading-4 text-muted-foreground/85">{meta}</span>
        ) : null}
      </span>
      {action ? (
        <span className="col-span-3 justify-self-stretch [&>*]:w-full sm:col-span-1 sm:justify-self-end sm:[&>*]:w-auto">
          {action}
        </span>
      ) : null}
    </section>
  );
}
