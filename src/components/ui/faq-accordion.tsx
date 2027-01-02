"use client";

import * as React from "react";
import { DUR } from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * FAQ ACCORDION: questions that open like they mean it
 *
 *   closed   a question on a hairline, with a plus
 *   opening  the answer eases open to its real height while its
 *            text settles in; the plus
 *            turns and folds into a minus
 *   closing  the answer fades first, then the space closes
 *   single   opening one closes the other in the same motion
 *
 * Up and Down move between questions, Home and End jump.
 * ───────────────────────────────────────────────────────── */

export interface FaqItem {
  question: string;
  answer: React.ReactNode;
  id?: string;
}

export interface FaqAccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  items: FaqItem[];
  /** One answer open at a time, or any number. */
  type?: "single" | "multiple";
  /** Questions open at first, by index. */
  defaultOpen?: number[];
  /** The questions' heading level. Use "h4" when the group already has an h3 title. */
  headingLevel?: "h3" | "h4";
}

const EASE = "cubic-bezier(0.16,1,0.3,1)";

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );

function PlusMinus({ open, reduced }: { open: boolean; reduced: boolean }) {
  const t = reduced ? "none" : `transform ${DUR.view} ${EASE}, opacity ${DUR.view} ${EASE}`;
  return (
    <span
      aria-hidden="true"
      className="relative flex size-4 shrink-0 items-center justify-center"
      style={{ transform: open ? "rotate(180deg)" : "none", transition: t }}
    >
      <span className="absolute h-px w-3 rounded-full bg-current" />
      {/* The upright folds flat to make the minus. */}
      <span
        className="absolute h-3 w-px rounded-full bg-current"
        style={{
          transform: open ? "rotate(90deg) scaleY(0.4)" : "none",
          opacity: open ? 0 : 1,
          transition: t,
        }}
      />
    </span>
  );
}

export function FaqAccordion({
  items,
  type = "single",
  defaultOpen = [],
  headingLevel: Heading = "h3",
  className = "",
  ...props
}: FaqAccordionProps) {
  const reduced = useReducedMotion();
  const id = React.useId();
  const [open, setOpen] = React.useState<Set<number>>(
    () => new Set(type === "single" ? defaultOpen.slice(0, 1) : defaultOpen),
  );
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);

  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(type === "single" ? [] : prev);
      if (prev.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const moves: Record<string, number> = {
      ArrowDown: i + 1,
      ArrowUp: i - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    buttons.current[(moves[e.key] + items.length) % items.length]?.focus();
  };

  return (
    <div className={`w-full border-b border-border ${className}`} {...props}>
      {items.map((item, i) => {
        const isOpen = open.has(i);
        const key = item.id ?? `${id}-${i}`;
        return (
          <div key={key} className="border-t border-border">
            <Heading>
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                id={`${key}-q`}
                aria-expanded={isOpen}
                aria-controls={`${key}-a`}
                onClick={() => toggle(i)}
                onKeyDown={(e) => onKeyDown(e, i)}
                className={`cursor-pointer group flex w-full items-center justify-between gap-6 rounded-lg py-4 text-left text-[15px] outline-none transition-colors duration-[var(--dur-quick)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                  isOpen ? "text-foreground" : "text-foreground/80 hover:text-foreground"
                }`}
              >
                <span className="font-medium tracking-[-0.01em]">{item.question}</span>
                <span
                  className={`transition-colors duration-[var(--dur-quick)] ${isOpen ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"}`}
                >
                  <PlusMinus open={isOpen} reduced={reduced} />
                </span>
              </button>
            </Heading>
            <div
              id={`${key}-a`}
              role="region"
              aria-labelledby={`${key}-q`}
              inert={!isOpen}
              className="grid"
              style={{
                gridTemplateRows: isOpen ? "1fr" : "0fr",
                transition: reduced ? "none" : `grid-template-rows ${DUR.view} ${EASE}`,
              }}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  className="pb-5 pr-10 text-[14px] leading-relaxed text-muted-foreground"
                  style={{
                    opacity: isOpen ? 1 : 0,
                    transform: isOpen ? "none" : "translateY(-0.25rem)",
                    transition: reduced
                      ? "none"
                      : isOpen
                        ? `opacity ${DUR.view} ${EASE}, transform ${DUR.view} ${EASE}`
                        : `opacity ${DUR.exit} ease-out, transform ${DUR.exit} ease-out`,
                  }}
                >
                  {item.answer}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
