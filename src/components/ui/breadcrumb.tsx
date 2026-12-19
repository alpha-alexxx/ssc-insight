"use client";

import * as React from "react";
import Link from "next/link";
import { ROUTE_BACK } from "@/components/ui/page-transition";
import {
  EASE_OUT,
  INTERACTION_FOCUS,
  useInteractionReducedMotion,
} from "@/components/ui/ui-interaction-motion";

/* ─────────────────────────────────────────────────────────
 * BREADCRUMB: where you are, and the way back
 *
 *   Hyperblur rebuild (`hyperblur/breadcrumbs.tsx` is the reference
 *   original): a 12px chevron between crumbs, muted links whose label
 *   sweeps an underline on hover, per-crumb truncation through a CSS var
 *   (shrinking under a 359px container), and the last crumb as the page —
 *   not a link, aria-current="page".
 *
 *   long     past `max` crumbs the middle folds into "…"; pressing it
 *            opens them in place, each crumb's width easing open with a
 *            short stagger (the registry's dropdown-menu fold is
 *            reference-only: workspace trails never exceed four crumbs)
 *   current  the last crumb is the page you're on: not a link,
 *            aria-current="page"
 * ───────────────────────────────────────────────────────── */

export interface Crumb {
  label: string;
  href?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  /**
   * Hidden below `sm`, where a phone header has room for the page name alone.
   * Applied as a `max-sm:` variant on the crumb's own `li` (link and chevron
   * together), never through `useIsMobile` — the first paint has to be right.
   */
  hideOnPhone?: boolean;
}

export interface BreadcrumbProps {
  items: Crumb[];
  /** Crumbs shown before the middle folds; the first and the last two stay. */
  max?: number;
  className?: string;
}

/** Hyperblur's chevron — the "Workspace ›" glyph. */
function Chevron() {
  return (
    <span
      aria-hidden="true"
      className="inline-grid w-[22px] flex-none place-items-center text-muted-foreground/60 select-none @max-[359px]:w-[18px]"
    >
      <svg
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-3"
      >
        <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
      </svg>
    </span>
  );
}

const css = `
.brc-root { --brc-mw: 160px; container-type: inline-size; }
.brc-label {
  position: relative;
  display: block;
  max-width: var(--brc-mw);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.brc-link .brc-label::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: right;
  transition: transform 0.3s cubic-bezier(0.2, 0.9, 0.2, 1);
}
.brc-link:hover .brc-label::after { transform: scaleX(1); transform-origin: left; }
@container (max-width: 359px) {
  .brc-label { max-width: min(var(--brc-mw), 96px); }
  .brc-root { --brc-mw: 96px; }
}
@media (prefers-reduced-motion: reduce) {
  .brc-link .brc-label::after { transition: none; }
}
`;

export function Breadcrumb({ items, max = 4, className = "" }: BreadcrumbProps) {
  const reduced = useInteractionReducedMotion();
  const [expanded, setExpanded] = React.useState(false);
  const fold = items.length > max && !expanded;
  // Folded crumbs: everything between the first and the last two.
  const hiddenFrom = 1;
  const hiddenTo = items.length - 2;

  return (
    <nav aria-label="Breadcrumb" className={`brc-root @container min-w-0 ${className}`}>
      {/* The stylesheet always applies — it carries the truncation widths,
          not only the sweep motion; the media query inside freezes that. */}
      <style href="brc-underline" precedence="default">
        {css}
      </style>
      {/* One row, always. The trail lives in the app header now, where it is a
          flex item beside the search pill; `nowrap` means a tight row truncates
          a label (see `brc-label`) instead of stacking crumbs on a second line.
          The `li`/crumb `min-w-0` is what lets that truncation actually bite. */}
      <ol className="flex flex-nowrap items-center text-[13px]">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          const folds = items.length > max && i >= hiddenFrom && i < hiddenTo;
          const crumbClass = `inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 [&_svg]:size-3.5 ${INTERACTION_FOCUS}`;
          const body = (
            <span className="brc-label" title={item.label}>
              {item.icon}
              {item.label}
            </span>
          );
          const node = last ? (
            <span aria-current="page" className={`${crumbClass} font-medium text-foreground`}>
              {body}
            </span>
          ) : item.href ? (
            <Link
              href={item.href}
              transitionTypes={[ROUTE_BACK]}
              onClick={item.onClick}
              title={item.label}
              className={`brc-link ${crumbClass} cursor-pointer text-muted-foreground transition-colors duration-200 hover:text-foreground`}
            >
              {body}
            </Link>
          ) : (
            <button
              type="button"
              onClick={item.onClick}
              title={item.label}
              className={`brc-link ${crumbClass} cursor-pointer text-muted-foreground transition-colors duration-200 hover:text-foreground`}
            >
              {body}
            </button>
          );
          return (
            <React.Fragment key={`${item.label}-${i}`}>
              {folds && i === hiddenFrom && (
                <li
                  className="grid"
                  style={{
                    gridTemplateColumns: fold ? "1fr" : "0fr",
                    opacity: fold ? 1 : 0,
                    transition: reduced
                      ? "none"
                      : `grid-template-columns 320ms ${EASE_OUT}, opacity 160ms ${EASE_OUT}`,
                  }}
                  aria-hidden={!fold || undefined}
                >
                  <span className="flex min-w-0 items-center overflow-hidden">
                    <button
                      type="button"
                      tabIndex={fold ? 0 : -1}
                      aria-label={`Show ${hiddenTo - hiddenFrom} more`}
                      onClick={() => setExpanded(true)}
                      className={`mx-0.5 inline-flex h-6 items-center rounded-full px-1.5 text-muted-foreground cursor-pointer hover:bg-accent hover:text-foreground ${INTERACTION_FOCUS}`}
                    >
                      …
                    </button>
                    <Chevron />
                  </span>
                </li>
              )}
              <li
                className={`${folds ? "grid" : "flex min-w-0 items-center"}${
                  item.hideOnPhone ? " max-sm:hidden" : ""
                }`}
                aria-hidden={(folds && fold) || undefined}
                style={
                  folds
                    ? {
                        gridTemplateColumns: fold ? "0fr" : "1fr",
                        opacity: fold ? 0 : 1,
                        transition: reduced
                          ? "none"
                          : `grid-template-columns 380ms ${EASE_OUT} ${(i - hiddenFrom) * 40}ms, opacity 260ms ${EASE_OUT} ${(i - hiddenFrom) * 40 + 80}ms`,
                      }
                    : undefined
                }
              >
                <span
                  className={`flex min-w-0 items-center ${folds ? "overflow-hidden" : ""}`}
                  inert={(folds && fold) || undefined}
                >
                  {node}
                  {!last && <Chevron />}
                </span>
              </li>
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export default Breadcrumb;
