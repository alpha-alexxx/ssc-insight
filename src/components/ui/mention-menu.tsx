"use client";

import * as React from "react";
import { CommandIcon } from "@animateicons/react/lucide";

export interface MentionMenuOption {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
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
      ref={menuRef}
      id={id}
      role="listbox"
      aria-label={label}
      className="absolute bottom-[calc(100%+0.5rem)] left-3 z-50 w-[min(22rem,calc(100%-1.5rem))] overflow-hidden rounded-[var(--radius-floating)] border border-border bg-popover text-popover-foreground shadow-[var(--elev-pop)]"
    >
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
      <div className="flex flex-col p-attached">
        {options.map((option, index) => {
          const selected = index === activeIndex;
          return (
            <button
              key={option.id}
              id={`${id}-${option.id}`}
              type="button"
              role="option"
              aria-selected={selected}
              disabled={option.disabled}
              onMouseEnter={() => !option.disabled && onActiveIndexChange(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(option)}
              className={`flex min-h-10 items-start gap-related rounded-[var(--radius-control)] px-related py-related text-left ${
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
                <span className="block text-[0.8125rem] font-semibold">{option.label}</span>
                {option.description ? (
                  <span className="mt-attached block text-xs leading-4 text-muted-foreground">
                    {option.description}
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
