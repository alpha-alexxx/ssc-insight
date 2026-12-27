"use client";

import * as React from "react";
import { CommandIcon } from "@animateicons/react/lucide";

export interface MentionMenuOption {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  /** Concise explanation of why the option matched the current evidence. */
  matchReason?: string;
  /** What the command's scope will be if selected. */
  scopeSummary?: string;
  /** Marks the top compatible command when ready evidence is present. */
  bestMatch?: boolean;
}

export interface MentionMenuProps {
  id: string;
  label: string;
  trigger: "/" | "@";
  query: string;
  options: readonly MentionMenuOption[];
  activeIndex: number;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: MentionMenuOption) => void;
}

export interface MentionMenuListProps extends Omit<MentionMenuProps, "menuRef"> {
  listRef?: React.RefObject<HTMLDivElement | null>;
  className?: string;
  /** The hosting Sheet already renders a title and description. */
  hideHeader?: boolean;
}

/**
 * One option list shared by the anchored desktop popover and the phone Sheet.
 * Keeping the markup here means pointer and keyboard paths consume the exact
 * same labels, disabled state, match reasons and scope previews.
 */
export function MentionMenuList({
  id,
  label,
  trigger,
  query,
  options,
  activeIndex,
  listRef,
  onActiveIndexChange,
  onSelect,
  className = "",
  hideHeader = false,
}: MentionMenuListProps) {
  return (
    <div
      ref={listRef}
      id={id}
      role="listbox"
      aria-label={label}
      data-mention-menu-list=""
      className={`overflow-hidden ${className}`}
    >
      {hideHeader ? null : (
        <div className="flex items-center gap-related border-b border-border px-grouped py-related">
          <CommandIcon size={15} aria-hidden="true" className="text-primary" />
          <span className="text-xs font-semibold text-foreground">
            {trigger === "/" ? "Tools" : "Attach"}
          </span>
          <kbd className="ml-auto rounded-[var(--radius-control)] bg-muted px-attached py-attached font-mono text-xs text-muted-foreground">
            {trigger}
            {query}
          </kbd>
        </div>
      )}
      <div className="flex flex-col p-attached">
        {options.map((option, index) => {
          const selected = index === activeIndex;
          return (
            <button
              key={option.id}
              id={`${id}-${option.id}`}
              type="button"
              role="option"
              data-menu-option={option.id}
              data-menu-best-match={option.bestMatch ? "true" : undefined}
              aria-selected={selected}
              disabled={option.disabled}
              onMouseEnter={() => !option.disabled && onActiveIndexChange(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(option)}
              className={`flex min-h-10 items-start gap-related rounded-[var(--radius-control)] px-related py-related text-left pointer-coarse:min-h-11 ${
                option.disabled
                  ? "cursor-default opacity-45"
                  : selected
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground hover:bg-accent/70"
              }`}
            >
              <span className="mt-0.5 grid size-4 shrink-0 place-items-center text-primary">
                {option.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-ask font-semibold">{option.label}</span>
                {option.description ? (
                  <span className="mt-attached block text-xs leading-4 text-muted-foreground">
                    {option.description}
                  </span>
                ) : null}
                {option.bestMatch || option.matchReason ? (
                  <span
                    data-menu-match-reason=""
                    className="mt-1 flex flex-wrap items-center gap-1.5 text-xs leading-4"
                  >
                    {option.bestMatch ? (
                      <span className="rounded-full bg-primary/10 px-1.5 py-0.5 font-semibold text-primary">
                        Best match
                      </span>
                    ) : null}
                    {option.bestMatch && option.matchReason ? (
                      <span className="sr-only">: </span>
                    ) : null}
                    {option.matchReason ? (
                      <span className="text-muted-foreground">{option.matchReason}</span>
                    ) : null}
                  </span>
                ) : null}
                {option.scopeSummary ? (
                  <span
                    data-menu-scope=""
                    className="mt-1 block text-xs leading-4 text-muted-foreground"
                  >
                    Scope: {option.scopeSummary}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MentionMenu({
  id,
  label,
  trigger,
  query,
  options,
  activeIndex,
  menuRef,
  onActiveIndexChange,
  onSelect,
}: MentionMenuProps) {
  return (
    <div
      data-mention-menu=""
      className="absolute bottom-[calc(100%+var(--space-related))] left-3 z-50 w-[min(22rem,calc(100%-var(--space-6))] overflow-hidden rounded-[var(--radius-floating)] border border-border bg-popover text-popover-foreground shadow-[var(--elev-pop)]"
    >
      <MentionMenuList
        id={id}
        label={label}
        trigger={trigger}
        query={query}
        options={options}
        activeIndex={activeIndex}
        listRef={menuRef}
        onActiveIndexChange={onActiveIndexChange}
        onSelect={onSelect}
      />
    </div>
  );
}
