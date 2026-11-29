"use client";
import * as React from "react";
import { PlainIcon } from "@/components/icon";
import { SwipeRow } from "./swipe-row";
import { cn } from "@/lib/utils";

/**
 * Branched work tree — adapted from the Hyperblur `menu-branched` registry
 * component (installed verbatim, imported by nothing, at
 * `src/components/hyperblur/menu-branched.tsx`).
 *
 * Kept from the original because it is the whole point of the component:
 *  - the connector elbow (a vertical stem plus a horizontal arm) that draws
 *    itself in, each row 70ms behind the one above it;
 *  - one roving `tabIndex` across the visible rows, with ↑ ↓ Home End moving,
 *    → opening a branch or stepping into it, ← folding it or stepping out to
 *    the parent, Enter/Space acting, Escape folding;
 *  - every motion frozen under `prefers-reduced-motion`.
 *
 * Replaced for this surface:
 *  - the hardcoded dark palette (`#111` panel, `#ededed` ink, `#262626` rules,
 *    `#8f8f8f` chrome) — this tree is paper, so lines and text are semantic
 *    tokens and the accent is `--primary`;
 *  - the menu's `aria-selected` leaf state. A menu selects; a work tree
 *    *checks* and *expands*, so state lives in a real checkbox's
 *    `aria-checked` and in `aria-expanded` on branches.
 *
 * This file knows nothing about plans or todos — `work-blocks.tsx` builds the
 * nodes, so one renderer serves both record kinds.
 */

export type WorkNode = {
  id: string;
  label: React.ReactNode;
  /** Second line: category, question/mark counts, recorded result. */
  meta?: React.ReactNode;
  /** Leaf actions (Start, Log attempt, Record result) as real buttons. */
  actions?: React.ReactNode;
  /** Omit for a node that is not a task (e.g. an action leaf). */
  checked?: boolean | "mixed";
  onToggle?: (next: boolean) => void;
  /** Leading visual before the checkbox: a type tile or a status mark. */
  lead?: React.ReactNode;
  /** External link leaf action. */
  href?: string | null;
  hrefLabel?: string;
  children?: WorkNode[];
  /** Whether the branch starts open. The caller decides from real state. */
  open?: boolean;
  /** A completed node reads quieter without disappearing. */
  done?: boolean;
  /** Opt out of the checkbox entirely (action-only leaf rows). */
  plain?: boolean;
  /**
   * A different leading control instead of the checkbox — a todo row cycles
   * three states with `TaskStatusButton`, which a two-state tick cannot
   * express. `onToggle` still drives the keyboard Space action.
   */
  control?: React.ReactNode;
  /**
   * Touch-only swipe on this row: drag right to tick, left to open its link.
   * Purely additive — the same actions stay visible as controls.
   */
  swipe?: { doneLabel?: string; canDone?: boolean; onDone?: () => void };
};

const css = `
.hw-sub { position: relative; margin: 0 0 0 14px; padding: 0 0 0 18px; list-style: none; }
.hw-sub > .hw-it { position: relative; }
.hw-sub > .hw-it::before {
  content: ""; position: absolute; left: -18px; top: 0; bottom: 0; width: 1px;
  background: color-mix(in oklab, var(--border) 62%, var(--muted-foreground) 38%);
  transform-origin: top center;
  animation: hw-stem 340ms cubic-bezier(.3,.7,.2,1) both;
  animation-delay: calc(var(--hw-i, 0) * 70ms);
}
.hw-sub > .hw-it:last-child::before { bottom: auto; height: 15px; }
.hw-sub > .hw-it::after {
  content: ""; position: absolute; left: -18px; top: 15px; width: 13px; height: 1px;
  background: color-mix(in oklab, var(--border) 62%, var(--muted-foreground) 38%);
  transform-origin: left center;
  animation: hw-arm 260ms cubic-bezier(.3,.7,.2,1) both;
  animation-delay: calc(var(--hw-i, 0) * 70ms + 130ms);
}
@keyframes hw-stem { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes hw-arm { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (prefers-reduced-motion: reduce) {
  .hw-sub > .hw-it::before,
  .hw-sub > .hw-it::after { animation: none; }
}
`;

function seedOpen(nodes: WorkNode[], into: string[] = []): string[] {
  for (const node of nodes) {
    if (node.children?.length && node.open) into.push(node.id);
    if (node.children?.length) seedOpen(node.children, into);
  }
  return into;
}

function visibleIds(
  nodes: WorkNode[],
  open: Set<string>,
  into: string[] = [],
): string[] {
  for (const node of nodes) {
    into.push(node.id);
    if (node.children?.length && open.has(node.id)) {
      visibleIds(node.children, open, into);
    }
  }
  return into;
}

function findTrail(
  nodes: WorkNode[],
  id: string,
  trail: WorkNode[] = [],
): WorkNode[] | null {
  for (const node of nodes) {
    const next = [...trail, node];
    if (node.id === id) return next;
    if (node.children?.length) {
      const hit = findTrail(node.children, id, next);
      if (hit) return hit;
    }
  }
  return null;
}

export function WorkTree({
  nodes,
  ariaLabel,
  className,
}: {
  nodes: WorkNode[];
  ariaLabel: string;
  className?: string;
}) {
  const rootRef = React.useRef<HTMLUListElement>(null);
  const [open, setOpen] = React.useState<Set<string>>(
    () => new Set(seedOpen(nodes)),
  );
  const [focusId, setFocusId] = React.useState<string | null>(null);
  // The tree can be re-seeded when a day's nodes arrive after hydration;
  // only the branches the caller asked to open are added, never removed.
  const seeded = React.useRef(seedOpen(nodes).join("|"));
  React.useEffect(() => {
    const next = seedOpen(nodes).join("|");
    if (next === seeded.current) return;
    seeded.current = next;
    setOpen((current) => {
      const updated = new Set(current);
      for (const id of next ? next.split("|") : []) updated.add(id);
      return updated;
    });
  }, [nodes]);

  const order = visibleIds(nodes, open);
  const tabId = focusId && order.includes(focusId) ? focusId : (order[0] ?? null);

  function focusNode(id: string) {
    setFocusId(id);
    const el = rootRef.current?.querySelector<HTMLElement>(
      `[data-node="${CSS.escape(id)}"]`,
    );
    el?.focus();
  }

  function toggleOpen(id: string, force?: boolean) {
    setOpen((current) => {
      const has = current.has(id);
      const next = force === undefined ? !has : force;
      if (next === has) return current;
      const updated = new Set(current);
      if (next) updated.add(id);
      else updated.delete(id);
      return updated;
    });
  }

  function handleKey(event: React.KeyboardEvent<HTMLUListElement>) {
    const holder = (event.target as HTMLElement).closest<HTMLElement>("[data-node]");
    const id = holder?.dataset.node;
    if (!id) return;
    const trail = findTrail(nodes, id);
    const node = trail?.[trail.length - 1];
    if (!trail || !node) return;
    const index = order.indexOf(id);
    const hasKids = Boolean(node.children?.length);
    const isOpen = open.has(id);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (index < order.length - 1) focusNode(order[index + 1]!);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index > 0) focusNode(order[index - 1]!);
    } else if (event.key === "Home") {
      event.preventDefault();
      if (order[0]) focusNode(order[0]);
    } else if (event.key === "End") {
      event.preventDefault();
      if (order.length) focusNode(order[order.length - 1]!);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      if (hasKids && !isOpen) toggleOpen(id, true);
      else if (hasKids && isOpen) {
        const first = node.children?.[0];
        if (first) focusNode(first.id);
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (hasKids && isOpen) toggleOpen(id, false);
      else if (trail.length > 1) focusNode(trail[trail.length - 2]!.id);
    } else if (event.key === " " || event.key === "Enter") {
      // Space ticks; Enter opens. On a leaf the two are the same thing.
      if (event.key === " " && !node.plain && node.onToggle) {
        event.preventDefault();
        node.onToggle(node.checked !== true);
      } else if (hasKids) {
        event.preventDefault();
        toggleOpen(id);
      } else if (!node.plain && node.onToggle) {
        event.preventDefault();
        node.onToggle(node.checked !== true);
      }
    } else if (event.key === "Escape") {
      if (hasKids && isOpen) {
        event.preventDefault();
        toggleOpen(id, false);
      }
    }
  }

  function rows(list: WorkNode[], level: number): React.ReactNode {
    return list.map((node, index) => {
      const hasKids = Boolean(node.children?.length);
      const isOpen = hasKids && open.has(node.id);

      function activate() {
        setFocusId(node.id);
        if (hasKids) toggleOpen(node.id);
        else if (!node.plain && node.onToggle) node.onToggle(node.checked !== true);
      }

      const rowBody = (
        <div
          className={cn(
            "group/row -mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1.5",
            "transition-colors hover:bg-accent/60 motion-reduce:transition-none",
          )}
          onClick={activate}
        >
          {node.control ? (
            <span
              className="mt-0.5 shrink-0"
              onClick={(event) => event.stopPropagation()}
            >
              {node.control}
            </span>
          ) : !node.plain ? (
            <span
              className="mt-0.5 shrink-0"
              onClick={(event) => event.stopPropagation()}
            >
              <RowCheck
                checked={node.checked}
                label={typeof node.label === "string" ? node.label : node.id}
                onToggle={node.onToggle}
              />
            </span>
          ) : null}
          {node.lead ? (
            <span className="mt-0.5 shrink-0" aria-hidden="true">
              {node.lead}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span
                className={cn(
                  "min-w-0 break-words text-[14px] font-medium leading-snug",
                  node.done
                    ? "text-muted-foreground line-through decoration-border"
                    : "text-foreground",
                )}
              >
                {node.label}
              </span>
              {node.href ? (
                <a
                  href={node.href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  onClick={(event) => event.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary underline-offset-4 hover:underline"
                >
                  {node.hrefLabel ?? "Open"}
                  <PlainIcon name="arrowUpRight" size={11} />
                </a>
              ) : null}
            </div>
            {node.meta ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                {node.meta}
              </div>
            ) : null}
          </div>
          {node.actions ? (
            <div
              className="flex shrink-0 items-center gap-1.5"
              onClick={(event) => event.stopPropagation()}
            >
              {node.actions}
            </div>
          ) : null}
          {hasKids ? (
            <span
              aria-hidden="true"
              className={cn(
                "mt-1 shrink-0 text-muted-foreground transition-transform duration-300",
                "motion-reduce:transition-none",
                isOpen ? "rotate-90 text-primary" : "rotate-0",
              )}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 3.5 10.5 8 6 12.5" />
              </svg>
            </span>
          ) : null}
        </div>
      );

      return (
        <li
          key={node.id}
          role="treeitem"
          data-node={node.id}
          aria-level={level}
          aria-expanded={hasKids ? isOpen : undefined}
          // A treeitem requires a selection state. Nothing here is "selected"
          // in the cursor sense, so the state that matters — is this task
          // checked — is published as both `aria-checked` (the real model) and
          // `aria-selected` (the role's required attribute, same value), which
          // is the convention a checkbox tree follows.
          aria-checked={node.checked === undefined ? undefined : node.checked === true}
          aria-selected={node.checked === undefined ? false : node.checked === true}
          tabIndex={node.id === tabId ? 0 : -1}
          style={{ "--hw-i": index } as React.CSSProperties}
          className="hw-it outline-none"
          onFocus={(event) => {
            if (event.target === event.currentTarget) setFocusId(node.id);
          }}
        >
          {node.swipe ? (
            <SwipeRow
              canDone={node.swipe.canDone}
              doneLabel={node.swipe.doneLabel}
              onDone={node.swipe.onDone}
              href={node.href}
              linkLabel={node.hrefLabel ?? "Open"}
            >
              {rowBody}
            </SwipeRow>
          ) : (
            rowBody
          )}
          {isOpen ? (
            <ul role="group" className="hw-sub">
              {rows(node.children ?? [], level + 1)}
            </ul>
          ) : null}
        </li>
      );
    });
  }

  return (
    <>
      <style href="hw-work-tree" precedence="default">
        {css}
      </style>
      <ul
        ref={rootRef}
        role="tree"
        aria-label={ariaLabel}
        onKeyDown={handleKey}
        className={cn("flex flex-col", className)}
      >
        {rows(nodes, 1)}
      </ul>
    </>
  );
}

/**
 * The tick control: a real checkbox (forms, Space, screen readers), styled as
 * part of the row, whose tick is drawn rather than swapped in.
 */
function RowCheck({
  checked,
  label,
  onToggle,
}: {
  checked?: boolean | "mixed";
  label: string;
  onToggle?: (next: boolean) => void;
}) {
  const on = checked === true;
  const mixed = checked === "mixed";
  return (
    <span className="relative flex size-4 items-center justify-center">
      <input
        type="checkbox"
        tabIndex={-1}
        checked={on}
        aria-checked={mixed ? "mixed" : on}
        aria-label={`Mark ${label} ${on ? "incomplete" : "complete"}`}
        onChange={(event) => onToggle?.(event.target.checked)}
        className={cn(
          "size-4 cursor-pointer appearance-none rounded-[5px] border transition-colors",
          on || mixed
            ? "border-primary bg-primary"
            : "border-border bg-background hover:border-muted-foreground",
        )}
      />
      {on || mixed ? (
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="pointer-events-none absolute size-4 text-primary-foreground"
          aria-hidden="true"
        >
          <path
            d={mixed ? "M4.5 8h7" : "M4 8.4 6.8 11 12 5.2"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
    </span>
  );
}

export default WorkTree;
